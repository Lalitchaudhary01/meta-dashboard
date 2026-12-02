import type { Metadata } from "next";
import { GroupsWorkspace } from "@/components/groups/groups-workspace";

export const metadata: Metadata = {
  title: "Contact Groups",
  description:
    "Organize contacts into targeted static groups and dynamic segments.",
};

export default function GroupsPage() {
  return <GroupsWorkspace />;
}
