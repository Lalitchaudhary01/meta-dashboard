import type { Metadata } from "next";
import { GeneralSettingsWorkspace } from "@/components/settings/general-settings-workspace";

export const metadata: Metadata = { title: "General Settings" };

export default function SettingsPage() {
  return <GeneralSettingsWorkspace />;
}
