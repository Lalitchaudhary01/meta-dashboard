import type { Metadata } from "next";
import { SecurityWorkspace } from "@/features/security";

export const metadata: Metadata = { title: "Security" };

export default function SecuritySettingsPage() {
  return <SecurityWorkspace />;
}
