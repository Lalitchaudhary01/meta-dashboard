import type { Metadata } from "next";
import { MessageReportsWorkspace } from "@/features/message-reports";

export const metadata: Metadata = {
  title: "Message Reports",
};

export default function MessageReportsPage() {
  return <MessageReportsWorkspace />;
}
