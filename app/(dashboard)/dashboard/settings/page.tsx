import type { Metadata } from "next";
import { GeneralSettingsWorkspace } from "@/features/general-settings";

export const metadata: Metadata = { title: "General Settings" };

export default function SettingsPage() {
  return <GeneralSettingsWorkspace />;
}
