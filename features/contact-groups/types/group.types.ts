import type { ContactGroup, GroupType } from "@/types/crm";

export interface GetGroupsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  type?: GroupType | "all";
}

export interface ContactGroupWithCount extends ContactGroup {
  memberCount: number;
}

export interface PaginatedGroupsResult {
  items: ContactGroupWithCount[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  stats: {
    totalGroups: number;
    staticCount: number;
    dynamicCount: number;
    totalUniqueMembers: number;
  };
}

