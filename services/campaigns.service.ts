import { isValidPhoneNumber } from "@/services/contacts.service";
import { resolveGroupMembers } from "@/services/groups.service";
import type {
  Campaign,
  Contact,
  ContactGroup,
  WhatsAppTemplate,
} from "@/types/crm";

export interface AudienceEligibilitySummary {
  totalSelectedContacts: number;
  eligibleContacts: Contact[];
  optedOutContacts: Contact[];
  pendingContacts: Contact[];
  invalidPhoneContacts: Contact[];
  ineligibleCount: number;
}

export function computeCampaignAudienceEligibility(
  selectedContactIds: readonly string[],
  selectedGroupIds: readonly string[],
  contacts: readonly Contact[],
  groups: readonly ContactGroup[]
): AudienceEligibilitySummary {
  const uniqueContactMap = new Map<string, Contact>();
  const contactById = new Map(contacts.map((c) => [c.id, c]));

  for (const contactId of selectedContactIds) {
    const found = contactById.get(contactId);
    if (found) uniqueContactMap.set(found.id, found);
  }

  for (const groupId of selectedGroupIds) {
    const group = groups.find((g) => g.id === groupId);
    if (group) {
      const members = resolveGroupMembers(group, contacts);
      for (const member of members) {
        uniqueContactMap.set(member.id, member);
      }
    }
  }

  const allSelected = Array.from(uniqueContactMap.values());
  const eligibleContacts: Contact[] = [];
  const optedOutContacts: Contact[] = [];
  const pendingContacts: Contact[] = [];
  const invalidPhoneContacts: Contact[] = [];

  for (const contact of allSelected) {
    if (!isValidPhoneNumber(contact.countryCode, contact.phone)) {
      invalidPhoneContacts.push(contact);
      continue;
    }
    if (contact.optInStatus === "opted_out") {
      optedOutContacts.push(contact);
      continue;
    }
    if (contact.optInStatus === "pending") {
      pendingContacts.push(contact);
      continue;
    }
    eligibleContacts.push(contact);
  }

  return {
    totalSelectedContacts: allSelected.length,
    eligibleContacts,
    optedOutContacts,
    pendingContacts,
    invalidPhoneContacts,
    ineligibleCount:
      optedOutContacts.length +
      pendingContacts.length +
      invalidPhoneContacts.length,
  };
}

export function renderTemplateBody(
  template: WhatsAppTemplate,
  mappings: Record<string, string>,
  sampleContact?: Contact
): string {
  let rendered = template.body;
  for (const variable of template.variables) {
    const rawValue = mappings[variable] ?? `{{${variable}}}`;
    let resolved = rawValue;
    if (sampleContact) {
      resolved = resolved
        .replace(/\{\{contact\.name\}\}/gi, sampleContact.name)
        .replace(/\{\{contact\.company\}\}/gi, sampleContact.company || "your team")
        .replace(/\{\{contact\.city\}\}/gi, sampleContact.city || "your city");
    }
    rendered = rendered.replaceAll(`{{${variable}}}`, resolved);
  }
  return rendered;
}

export function buildCampaignReportCsv(campaign: Campaign): string {
  const header = ["Recipient Name", "Phone", "Status", "Failure Reason", "Updated"].join(",");
  const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const lines = campaign.recipients.map((r) =>
    [
      escapeCell(r.name),
      escapeCell(r.phone),
      escapeCell(r.status),
      escapeCell(r.failureReason ?? ""),
      escapeCell(r.updatedAt),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

