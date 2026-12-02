// --- General Settings ---
export type TimeFormatOption = "12h" | "24h";
export type UiDensityOption = "comfortable" | "compact";

export interface WorkspaceProfileSettings {
  workspaceName: string;
  companyLegalName: string;
  companyEmail: string;
  companyPhone: string;
  websiteUrl: string;
  logoDataUrl: string | null;
  businessDescription: string;
}

export interface BusinessInfoSettings {
  address: string;
  country: string;
  state: string;
  city: string;
  postalCode: string;
  timezone: string;
  defaultCountryCode: string;
}

export interface RegionalPreferencesSettings {
  defaultLanguage: string;
  timezone: string;
  dateFormat: string;
  timeFormat: TimeFormatOption;
  currency: string;
  weekStartDay: string;
}

export interface MessagingPreferencesSettings {
  defaultWhatsAppAccountId: string;
  defaultMessageLanguage: string;
  defaultCountryCode: string;
  defaultTemplateCategory: "Marketing" | "Utility" | "Authentication";
  showTemplatePreviews: boolean;
  includeOptOutReminder: boolean;
}

export interface WorkspaceAppPreferences {
  showWorkspaceNameInHeader: boolean;
  defaultLandingPage: "/dashboard" | "/dashboard/inbox" | "/dashboard/campaigns" | "/dashboard/analytics";
  defaultDateRange: "today" | "last_7_days" | "last_30_days" | "last_90_days";
  showDemoSummaryBanner: boolean;
  compactTableRows: boolean;
  uiDensity: UiDensityOption;
}

export interface WorkspaceSettingsState {
  profile: WorkspaceProfileSettings;
  business: BusinessInfoSettings;
  regional: RegionalPreferencesSettings;
  messaging: MessagingPreferencesSettings;
  workspacePrefs: WorkspaceAppPreferences;
}

// --- Notifications ---
export interface EmailNotificationToggles {
  campaignCompleted: boolean;
  campaignFailed: boolean;
  newIncomingMessage: boolean;
  newContactAdded: boolean;
  newTeamMemberJoined: boolean;
  teamInvitations: boolean;
  apiConnectionIssues: boolean;
  webhookFailures: boolean;
  securityAlerts: boolean;
  weeklyPerformanceSummary: boolean;
}

export interface InAppNotificationToggles {
  newMessages: boolean;
  unreadConversations: boolean;
  campaignStatusUpdates: boolean;
  contactImportCompleted: boolean;
  templateApprovalUpdates: boolean;
  teamActivity: boolean;
  systemAlerts: boolean;
}

export interface WhatsAppNotificationToggles {
  campaignCompletionAlerts: boolean;
  failedCampaignAlerts: boolean;
  dailyUsageSummary: boolean;
  importantAccountAlerts: boolean;
}

export interface NotificationDeliveryControls {
  doNotDisturb: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string;
  soundEnabled: boolean;
  desktopNotificationsEnabled: boolean;
}

export interface NotificationPreferencesState {
  email: EmailNotificationToggles;
  inApp: InAppNotificationToggles;
  whatsapp: WhatsAppNotificationToggles;
  controls: NotificationDeliveryControls;
}

export type NotificationCategory =
  | "Campaigns"
  | "Inbox"
  | "Contacts"
  | "Templates"
  | "Team"
  | "Security"
  | "System";

export interface NotificationHistoryItem {
  id: string;
  title: string;
  description: string;
  category: NotificationCategory;
  timestamp: string;
  read: boolean;
}

// --- Billing & Usage ---
export type BillingMessageCategory =
  | "Marketing"
  | "Utility"
  | "Authentication"
  | "Service";

export interface BillingUsageHistoryEntry {
  id: string;
  date: string;
  dateIso: string;
  category: BillingMessageCategory;
  messagesSent: number;
  delivered: number;
  estimatedCostUsd: number;
  status: "Demo Estimate" | "Normal" | "Near Alert Threshold";
}

export interface BillingInfoSettings {
  billingContact: string;
  billingEmail: string;
  businessName: string;
  billingAddress: string;
  country: string;
  currency: string;
}

export type SampleInvoiceStatus = "Paid" | "Pending" | "Overdue" | "Draft";

export interface BillingSampleInvoice {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  amountUsd: number;
  issueDate: string;
  dueDate: string;
  status: SampleInvoiceStatus;
  notes: string;
  lineItems: {
    description: string;
    quantity: string;
    estimatedAmountUsd: number;
  }[];
}

export interface UsageAlertsConfig {
  monthlyMessageThreshold: number;
  warningPercent: number;
  emailAlerts: boolean;
  inAppAlerts: boolean;
}

export interface BillingUsageChartPoint {
  label: string;
  currentMessages: number;
  previousMessages: number;
  monthlyCumulative: number;
}

// --- Security ---
export interface AccountSession {
  id: string;
  device: string;
  browser: string;
  operatingSystem: string;
  ipAddress: string;
  location: string;
  lastActive: string;
  isCurrent: boolean;
}

export type LoginHistoryStatus = "Successful" | "Failed" | "Blocked";

export interface LoginHistoryRecord {
  id: string;
  timestamp: string;
  dateIso: string;
  device: string;
  ipAddress: string;
  location: string;
  status: LoginHistoryStatus;
}

export interface SecurityActivityItem {
  id: string;
  title: string;
  category:
    | "Password"
    | "Login"
    | "Session"
    | "Permissions"
    | "API Credential"
    | "Security Alert";
  actor: string;
  timestamp: string;
  status: "Info" | "Success" | "Warning";
  details: string;
}

export interface SecurityState {
  accountEmail: string;
  passwordLastUpdated: string;
  twoFactorEnabled: boolean;
  twoFactorMethod: "Authenticator App (Demo)" | "Not Configured";
  loginVerificationEnabled: boolean;
  recoveryEmail: string;
  recoveryCodesRemaining: number;
  lastCredentialRotation: string;
  sessions: AccountSession[];
  loginHistory: LoginHistoryRecord[];
  securityActivity: SecurityActivityItem[];
}

