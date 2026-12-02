import type { Metadata } from "next";
import { TemplatesWorkspace } from "@/components/templates/templates-workspace";

export const metadata: Metadata = {
  title: "Message Templates",
  description: "Create, organize and manage your WhatsApp message templates.",
};

export default function TemplatesPage() {
  return <TemplatesWorkspace />;
}
