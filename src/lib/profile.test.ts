// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanProfileName, isProfilePhoto, profileInitials, profileLabel } from "./profile.ts";

test("initials come from the first and last word of the name", () => {
  assert.equal(profileInitials("ana maría lópez", null), "AL");
  assert.equal(profileInitials("Sam", "x@example.com"), "S");
  assert.equal(profileInitials("", "pat@example.com"), "P");
  assert.equal(profileInitials("  ", null), "?");
});

test("names are trimmed, spaces collapsed and capped", () => {
  assert.equal(cleanProfileName("  Ana   Lopez "), "Ana Lopez");
  assert.equal(cleanProfileName("x".repeat(100)).length, 40);
  assert.equal(cleanProfileName(null), "");
});

test("only small JPEG data URLs count as photos", () => {
  assert.equal(isProfilePhoto("data:image/jpeg;base64,AAAA"), true);
  assert.equal(isProfilePhoto("data:image/png;base64,AAAA"), false);
  assert.equal(isProfilePhoto("https://example.com/a.jpg"), false);
  assert.equal(isProfilePhoto("data:image/jpeg;base64,<script>"), false);
  assert.equal(isProfilePhoto(`data:image/jpeg;base64,${"A".repeat(70_000)}`), false);
});

test("the label falls back to the email's name part", () => {
  assert.equal(profileLabel({ name: "Ana", email: "a@example.com" }), "Ana");
  assert.equal(profileLabel({ name: "", email: "pat@example.com" }), "pat");
  assert.equal(profileLabel({ name: "", email: null }), "You");
});
