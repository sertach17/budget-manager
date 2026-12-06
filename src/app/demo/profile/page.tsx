import type { Metadata } from "next";
import { DemoProfile } from "../demo-pages";

export const metadata: Metadata = { title: "Profile · Budget Manager demo" };

export default function Page() {
  return <DemoProfile />;
}
