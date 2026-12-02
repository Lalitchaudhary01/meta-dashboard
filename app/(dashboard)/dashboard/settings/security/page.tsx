import type { Metadata } from "next";
import { SecurityWorkspace } from "@/components/settings/security-workspace";

export const metadata: Metadata = { title: "Security" };

export default function SecuritySettingsPage() {
  return <SecurityWorkspace />;
}
