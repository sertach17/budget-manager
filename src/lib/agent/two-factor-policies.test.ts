// Run with: npm test
//
// Agents sign in at assurance level aal1 and count as two-factor only through
// agent_approved() (supabase/migrations/20261116030000_agent_approvals.sql).
// A table added later with the plain "Require two-factor" rule hides its rows
// from every agent without an error, as transaction_splits did until
// 20261205000000_agent_splits_and_dates.sql. This checks each such table ends up
// with the agent-aware rule.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const dir = join(process.cwd(), "supabase", "migrations");
const APPROVALS = "20261116030000_agent_approvals.sql";

// Tables agents must never read; they may keep the plain rule.
const AGENTS_NEVER_READ = new Set<string>(["profiles"]);

test("tables added after agent approvals let approved agents pass two-factor", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const later = files.slice(files.indexOf(APPROVALS) + 1);
  assert.ok(later.length < files.length, `${APPROVALS} not found`);

  // The last "Require two-factor" statement for each table wins.
  const rule = new Map<string, { file: string; sql: string }>();
  const statement = /(?:create|alter) policy "Require two-factor" on public\.(\w+)[^;]*;/gi;
  for (const file of later) {
    const sql = readFileSync(join(dir, file), "utf8");
    for (const m of sql.matchAll(statement)) rule.set(m[1], { file, sql: m[0] });
  }

  for (const [table, { file, sql }] of rule) {
    if (AGENTS_NEVER_READ.has(table)) continue;
    assert.match(
      sql,
      /public\.agent_approved\(\)/,
      `${table}: its "Require two-factor" rule (last set in ${file}) hides it from agents; add "or (select public.agent_approved())"`,
    );
  }
});
