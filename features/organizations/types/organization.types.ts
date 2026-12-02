export interface OrganizationSummary {
  id: string;
  name: string;
  legalName: string | null;
  slug: string;
  email: string;
  phone: string | null;
  website: string | null;
  workspaceId: string;
  workspaceName: string;
  roleNames: string[];
}

export interface InvitationPreview {
  id: string;
  organizationId: string;
  organizationName: string;
  invitedEmail: string;
  roleName: string;
  department: string;
  message: string | null;
  status: "PENDING" | "ACCEPTED" | "EXPIRED" | "CANCELLED";
  expiresAt: string;
  userExists: boolean;
}

