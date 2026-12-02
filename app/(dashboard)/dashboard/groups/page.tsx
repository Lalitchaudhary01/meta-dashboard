import type { Metadata } from "next";
import { GroupsWorkspace } from "@/features/contact-groups";

export const metadata: Metadata = {
  title: "Contact Groups",
  description:
    "Organize contacts into targeted static groups and dynamic segments.",
};

export default function GroupsPage() {
  return <GroupsWorkspace />;
}
