import type {
  Contact,
  ContactGroup,
  SegmentCondition,
  SegmentDefinition,
} from "@/types/crm";

export function evaluateSegmentCondition(
  contact: Contact,
  condition: SegmentCondition
): boolean {
  const target = condition.value.trim().toLowerCase();
  if (!target) return true;

  if (condition.field === "tags") {
    const hasMatch = contact.tags.some((tag) =>
      condition.operator === "equals"
        ? tag.toLowerCase() === target
        : tag.toLowerCase().includes(target)
    );
    return condition.operator === "not_equals" ? !hasMatch : hasMatch;
  }

  const rawFieldValue = String(contact[condition.field] ?? "").toLowerCase();

  switch (condition.operator) {
    case "contains":
      return rawFieldValue.includes(target);
    case "equals":
      return rawFieldValue === target;
    case "not_equals":
      return rawFieldValue !== target;
    case "before":
      return rawFieldValue < target;
    case "after":
      return rawFieldValue > target;
    default:
      return false;
  }
}

export function evaluateSegmentContacts(
  contacts: readonly Contact[],
  segment?: SegmentDefinition
): Contact[] {
  if (!segment || segment.conditions.length === 0) {
    return [];
  }

  return contacts.filter((contact) => {
    if (segment.combinator === "AND") {
      return segment.conditions.every((cond) =>
        evaluateSegmentCondition(contact, cond)
      );
    }
    return segment.conditions.some((cond) =>
      evaluateSegmentCondition(contact, cond)
    );
  });
}

export function resolveGroupMembers(
  group: ContactGroup,
  contacts: readonly Contact[]
): Contact[] {
  if (group.type === "dynamic") {
    return evaluateSegmentContacts(contacts, group.segment);
  }
  const memberSet = new Set(group.memberIds);
  return contacts.filter((c) => memberSet.has(c.id));
}

export function buildGroupsCsv(
  groups: readonly ContactGroup[],
  contacts: readonly Contact[]
): string {
  const header = [
    "Group Name",
    "Type",
    "Members",
    "Description",
    "Created By",
    "Created Date",
    "Last Updated",
  ].join(",");

  const sanitizeFormulaCell = (val: string) =>
    /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  const escapeCell = (val: string) =>
    `"${sanitizeFormulaCell(val).replace(/"/g, '""')}"`;

  const lines = groups.map((g) => {
    const count = resolveGroupMembers(g, contacts).length;
    return [
      escapeCell(g.name),
      escapeCell(g.type === "dynamic" ? "Dynamic Segment" : "Static Group"),
      String(count),
      escapeCell(g.description),
      escapeCell(g.createdBy),
      escapeCell(g.createdAt),
      escapeCell(g.updatedAt),
    ].join(",");
  });

  return [header, ...lines].join("\n");
}

