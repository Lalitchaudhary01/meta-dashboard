"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Edit3,
  FolderPlus,
  Loader2,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { TagBadge } from "@/components/shared/tag-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { crmActions } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { formatFullPhone, OPT_IN_LABEL } from "../services/contact.client.service";
import type { Campaign, Contact, ContactGroup, Conversation } from "@/types/crm";

interface ContactDetailsDrawerProps {
  contact: Contact | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly ContactGroup[];
  conversations: readonly Conversation[];
  campaigns: readonly Campaign[];
  onEdit: (contact: Contact) => void;
  onDeleteRequest: (contact: Contact) => void;
  onAddTag: (contactId: string, tag: string) => Promise<void> | void;
  onRemoveTag: (contactId: string, tag: string) => Promise<void> | void;
  onAddToGroup: (contactId: string, groupId: string) => Promise<void> | void;
  onAddNote: (contactId: string, content: string) => Promise<void> | void;
}

export function ContactDetailsDrawer({
  contact,
  open,
  onOpenChange,
  groups,
  conversations,
  campaigns,
  onEdit,
  onDeleteRequest,
  onAddTag,
  onRemoveTag,
  onAddToGroup,
  onAddNote,
}: ContactDetailsDrawerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [tagDraft, setTagDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [openingWhatsApp, setOpeningWhatsApp] = useState(false);

  if (!contact) return null;

  const contactGroups = groups.filter((g) => contact.groupIds.includes(g.id));
  const availableStaticGroups = groups.filter(
    (g) => g.type === "static" && !contact.groupIds.includes(g.id)
  );
  const thread = conversations.find((c) => c.contactId === contact.id);
  const participatedCampaigns = campaigns.filter(
    (cmp) =>
      cmp.recipients.some((r) => r.contactId === contact.id) ||
      cmp.selectedGroupIds.some((gid) => contact.groupIds.includes(gid))
  );

  const optInTone =
    contact.optInStatus === "opted_in"
      ? "success"
      : contact.optInStatus === "pending"
        ? "warning"
        : "danger";

  async function handleOpenWhatsApp() {
    if (!contact || openingWhatsApp) return;
    setOpeningWhatsApp(true);
    try {
      const convId =
        await crmActions.openOrCreateServerConversationForContact(contact.id);
      onOpenChange(false);
      router.push(`/dashboard/inbox?conversationId=${convId}`);
      router.refresh();
    } catch (err) {
      toast({
        tone: "danger",
        title: "Could not open WhatsApp conversation",
        description:
          err instanceof Error
            ? err.message
            : "Unexpected error opening conversation.",
      });
    } finally {
      setOpeningWhatsApp(false);
    }
  }

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={contact.name}
      subtitle={contact.company || "Customer profile"}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onDeleteRequest(contact)}
            className="gap-1.5 text-xs text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit(contact);
              }}
              className="gap-1.5 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </Button>
            <Button
              size="sm"
              disabled={openingWhatsApp}
              onClick={handleOpenWhatsApp}
              className="gap-1.5 text-xs"
            >
              {openingWhatsApp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" />
              )}
              <span>{openingWhatsApp ? "Opening..." : "Open WhatsApp"}</span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Profile Summary */}
        <div className="flex items-center gap-3.5">
          <ContactAvatar name={contact.name} size="lg" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={OPT_IN_LABEL[contact.optInStatus]}
                tone={optInTone}
              />
              <StatusBadge
                label={contact.leadStatus}
                tone="neutral"
                withDot={false}
                className="capitalize"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Added {contact.createdAt} · Last interaction{" "}
              {contact.lastInteractionAt}
            </p>
          </div>
        </div>

        {/* Contact Details */}
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Phone className="h-3.5 w-3.5 text-tertiary" />
            <span className="font-medium text-foreground tabular-nums">
              {formatFullPhone(contact.countryCode, contact.phone)}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="h-3.5 w-3.5 text-tertiary" />
            <span className="text-muted-foreground">
              {contact.email || "No email address"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Building2 className="h-3.5 w-3.5 text-tertiary" />
            <span className="text-muted-foreground">
              {contact.company || "No company"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="h-3.5 w-3.5 text-tertiary" />
            <span className="text-muted-foreground">
              {[contact.city, contact.country].filter(Boolean).join(", ") ||
                "Location not specified"}
            </span>
          </div>
        </div>

        {/* WhatsApp Opt-in Information */}
        <div className="rounded-lg border border-border bg-background/60 p-3.5 text-xs space-y-1.5">
          <p className="flex items-center gap-1.5 font-medium text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>WhatsApp Opt-in Consent</span>
          </p>
          <div className="flex justify-between text-muted-foreground">
            <span>Status</span>
            <span className="font-medium text-foreground">
              {OPT_IN_LABEL[contact.optInStatus]}
            </span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Source</span>
            <span className="font-medium text-foreground">
              {contact.optInSource}
            </span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Updated</span>
            <span>{contact.optInUpdatedAt}</span>
          </div>
        </div>

        <Separator />

        {/* Tags */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">Tags</p>
          <div className="flex flex-wrap gap-1.5">
            {contact.tags.length === 0 ? (
              <span className="text-xs text-tertiary">No tags assigned</span>
            ) : (
              contact.tags.map((tag) => (
                <TagBadge
                  key={tag}
                  label={tag}
                  onRemove={() => onRemoveTag(contact.id, tag)}
                />
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tagDraft.trim()) return;
              onAddTag(contact.id, tagDraft.trim());
              setTagDraft("");
            }}
            className="flex gap-2"
          >
            <Input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="Add tag..."
              className="h-8 text-xs"
            />
            <Button type="submit" variant="outline" size="sm" className="h-8">
              <Plus className="h-3.5 w-3.5" />
              Add Tag
            </Button>
          </form>
        </div>

        <Separator />

        {/* Groups */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">Groups</p>
          <div className="flex flex-wrap gap-1.5">
            {contactGroups.length === 0 ? (
              <span className="text-xs text-tertiary">Not in any static group</span>
            ) : (
              contactGroups.map((grp) => (
                <TagBadge key={grp.id} label={grp.name} />
              ))
            )}
          </div>
          {availableStaticGroups.length > 0 ? (
            <div className="flex gap-2">
              <Select
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="h-8 flex-1 text-xs"
              >
                <option value="">Select a group...</option>
                {availableStaticGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedGroupId}
                onClick={() => {
                  if (!selectedGroupId) return;
                  onAddToGroup(contact.id, selectedGroupId);
                  setSelectedGroupId("");
                }}
                className="h-8 gap-1 text-xs"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Add to Group
              </Button>
            </div>
          ) : null}
        </div>

        <Separator />

        {/* Message History */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Message History
          </p>
          {thread && thread.messages.length > 0 ? (
            <div className="space-y-2">
              {thread.messages.slice(-3).map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-md border border-border bg-background/60 p-2.5 text-xs"
                >
                  <div className="flex justify-between text-[11px] text-tertiary">
                    <span className="font-medium text-foreground">
                      {msg.senderName}
                    </span>
                    <span>
                      {msg.dateLabel}, {msg.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{msg.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-tertiary">No message history yet.</p>
          )}
        </div>

        <Separator />

        {/* Campaign Participation */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Campaign Participation
          </p>
          {participatedCampaigns.length === 0 ? (
            <p className="text-xs text-tertiary">No campaigns targeted yet.</p>
          ) : (
            <div className="space-y-1.5">
              {participatedCampaigns.map((cmp) => (
                <div
                  key={cmp.id}
                  className="flex items-center justify-between rounded-md border border-border bg-background/60 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Megaphone className="h-3.5 w-3.5 text-tertiary" />
                    {cmp.name}
                  </span>
                  <StatusBadge label={cmp.status} tone="neutral" withDot={false} />
                </div>
              ))}
            </div>
          )}
        </div>

        <Separator />

        {/* Notes */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">Notes</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteDraft.trim()) return;
              onAddNote(contact.id, noteDraft.trim());
              setNoteDraft("");
            }}
            className="space-y-2"
          >
            <Textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a note about this contact..."
              className="min-h-[58px] text-xs"
            />
            <Button type="submit" size="sm" variant="outline" className="h-7 text-xs">
              Save Note
            </Button>
          </form>
          {contact.notes.map((note) => (
            <div
              key={note.id}
              className="rounded-md border border-border bg-background/60 p-2.5 text-xs space-y-1"
            >
              <p className="text-foreground">{note.content}</p>
              <p className="text-[10.5px] text-tertiary">
                {note.author} · {note.createdAt}
              </p>
            </div>
          ))}
        </div>

        <Separator />

        {/* Activity Timeline */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-foreground">
            Activity Timeline
          </p>
          <ActivityTimeline items={contact.activities} />
        </div>
      </div>
    </SideDrawer>
  );
}

