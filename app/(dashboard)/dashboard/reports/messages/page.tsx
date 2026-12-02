import type { Metadata } from "next";
import { MessageReportsWorkspace } from "@/components/reports/message-reports-workspace";

export const metadata: Metadata = {
  title: "Message Reports",
};

export default function MessageReportsPage() {
  return <MessageReportsWorkspace />;
}
