import { INITIAL_TEMPLATES } from "@/config/modules-demo-data";
import { INITIAL_CAMPAIGNS, INITIAL_CONTACTS, INITIAL_CONVERSATIONS, INITIAL_GROUPS } from "@/config/crm-demo-data";
import type { ManagedTemplate } from "@/types/modules";

export {
  CURRENT_AGENT,
  DEMO_AGENTS,
  GROUP_COLOR_OPTIONS,
  INITIAL_CAMPAIGNS,
  INITIAL_CONTACTS,
  INITIAL_CONVERSATIONS,
  INITIAL_GROUPS,
} from "@/config/crm-demo-data";

export const WHATSAPP_TEMPLATES: readonly ManagedTemplate[] = INITIAL_TEMPLATES.filter(
  (tpl) => tpl.status === "Approved"
);

export const CRM_SEED_SUMMARY = {
  contacts: INITIAL_CONTACTS.length,
  groups: INITIAL_GROUPS.length,
  conversations: INITIAL_CONVERSATIONS.length,
  campaigns: INITIAL_CAMPAIGNS.length,
  templates: INITIAL_TEMPLATES.length,
};

