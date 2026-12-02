"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Plus,
  StickyNote,
  UserCheck,
} from "lucide-react";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { StatusBadge } from "@/components/shared/status-badge";
import { TagBadge } from "@/components/shared/tag-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { internalNoteSchema } from "../schemas/inbox.schema";
import { formatFullPhone, OPT_IN_LABEL } from "@/features/contacts";
import type { TeamMember } from "@/types/admin";
import type { Contact, Conversation } from "@/types/crm";

interface CustomerInfoPanelProps {
  contact: Contact | null;
  conversation: Conversation | null;
  teamMembers?: readonly TeamMember[];
  onAssignAgent: (agent: string | null, userId?: string | null) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onAddNote: (content: string) => void;
}

export function CustomerInfoPanel({
  contact,
  conversation,
  teamMembers = [],
  onAssignAgent,
  onAddTag,
  onRemoveTag,
  onAddNote,
}: CustomerInfoPanelProps) {
  const [newTag, setNewTag] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  if (!contact || !conversation) {
    return (
      <aside className="hidden xl:flex h-full items-center justify-center border-l border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Select a conversation to view customer details.
      </aside>
    );
  }

  function handleAddTagSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed) return;
    onAddTag(trimmed);
    setNewTag("");
  }

  function handleAddNoteSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = internalNoteSchema.safeParse({ content: noteInput });
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message ?? "Invalid note");
      return;
    }
    onAddNote(parsed.data.content);
    setNoteInput("");
    setNoteError(null);
  }

  const optInTone =
    contact.optInStatus === "opted_in"
      ? "success"
      : contact.optInStatus === "pending"
        ? "warning"
        : "danger";

  return (
    <aside
      aria-label="Customer information"
      className="flex h-full flex-col overflow-y-auto border-l border-border bg-card p-4 space-y-5"
    >
      {/* Profile header */}
      <div className="flex items-start gap-3">
        <ContactAvatar
          name={contact.name}
          size="lg"
          online={conversation.isOnline}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-sm font-semibold text-foreground">
            {contact.name}
          </h3>
          <p className="truncate text-xs text-muted-foreground">
            {contact.company || "Individual"}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <StatusBadge label={OPT_IN_LABEL[contact.optInStatus]} tone={optInTone} />
            <StatusBadge
              label={contact.leadStatus}
              tone="neutral"
              withDot={false}
              className="capitalize"
            />
          </div>
        </div>
      </div>

      {/* Contact Details */}
      <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Phone className="h-3.5 w-3.5 shrink-0 text-tertiary" />
          <span className="truncate text-foreground tabular-nums">
            {formatFullPhone(contact.countryCode, contact.phone)}
          </span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Mail className="h-3.5 w-3.5 shrink-0 text-tertiary" />
          <span className="truncate">{contact.email || "No email"}</span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-tertiary" />
          <span className="truncate">{contact.company || "No company"}</span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-tertiary" />
          <span className="truncate">
            {[contact.city, contact.country].filter(Boolean).join(", ") ||
              "Location unset"}
          </span>
        </div>
      </div>

      {/* Assignment */}
      <div className="space-y-1.5">
        <label
          htmlFor="inbox-assignee"
          className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"
        >
          <UserCheck className="h-3.5 w-3.5 text-tertiary" />
          <span>Assigned employee</span>
        </label>
        <Select
          id="inbox-assignee"
          value={conversation.assignedTo ?? ""}
          onChange={(e) => {
            const selectedName = e.target.value || null;
            const matchedMember = selectedName
              ? teamMembers.find((m) => m.name === selectedName)
              : undefined;
            onAssignAgent(selectedName, matchedMember?.userId ?? null);
          }}
          className="h-8 text-xs"
        >
          <option value="">Unassigned</option>
          {teamMembers
            .filter((m) => m.status === "Active")
            .map((member) => (
              <option key={member.id} value={member.name}>
                {member.name}
              </option>
            ))}
        </Select>
      </div>

      <Separator />

      {/* Labels / Tags */}
      <div className="space-y-2">
        <p className="text-[11px] font-medium text-muted-foreground">Labels</p>
        <div className="flex flex-wrap gap-1.5">
          {contact.tags.length === 0 ? (
            <span className="text-[11px] text-tertiary">No labels added</span>
          ) : (
            contact.tags.map((tag) => (
              <TagBadge
                key={tag}
                label={tag}
                onRemove={() => onRemoveTag(tag)}
              />
            ))
          )}
        </div>
        <form onSubmit={handleAddTagSubmit} className="flex gap-1.5 pt-1">
          <Input
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="Add label..."
            className="h-7 text-xs"
          />
          <Button type="submit" variant="outline" size="sm" className="h-7 px-2">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>

      <Separator />

      {/* Internal Notes */}
      <div className="space-y-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <StickyNote className="h-3.5 w-3.5 text-tertiary" />
          <span>Internal notes</span>
        </p>

        <form onSubmit={handleAddNoteSubmit} className="space-y-1.5">
          <Textarea
            value={noteInput}
            onChange={(e) => {
              setNoteInput(e.target.value);
              if (noteError) setNoteError(null);
            }}
            placeholder="Add an internal note for your team..."
            rows={2}
            className="min-h-[60px] text-xs"
          />
          {noteError ? (
            <p className="text-[11px] text-danger">{noteError}</p>
          ) : null}
          <Button type="submit" size="sm" variant="outline" className="h-7 w-full text-xs">
            Add internal note
          </Button>
        </form>

        <div className="space-y-2">
          {(conversation.internalNotes?.length ?? 0) === 0 &&
          contact.notes.length === 0 ? (
            <p className="text-[11px] text-tertiary">No internal notes yet.</p>
          ) : (
            <>
              {(conversation.internalNotes ?? []).map((note) => (
                <div
                  key={note.id}
                  className="rounded-md border border-border bg-background/60 p-2.5 text-xs space-y-1"
                >
                  <p className="text-foreground leading-relaxed">{note.content}</p>
                  <p className="text-[10.5px] text-tertiary">
                    {note.authorName} · {note.createdAt}
                  </p>
                </div>
              ))}
              {contact.notes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-md border border-border bg-background/60 p-2.5 text-xs space-y-1"
                >
                  <p className="text-foreground leading-relaxed">{note.content}</p>
                  <p className="text-[10.5px] text-tertiary">
                    {note.author} · {note.createdAt}
                  </p>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <Separator />

      {/* Conversation History Summary */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium text-muted-foreground">
            Conversation summary
          </p>
          <Link
            href="/dashboard/contacts"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
          >
            <span>Directory</span>
            <ExternalLink className="h-2.5 w-2.5" />
          </Link>
        </div>
        <div className="rounded-md border border-border bg-background/60 p-2.5 text-[11.5px] text-muted-foreground space-y-1">
          <div className="flex justify-between">
            <span>Total messages</span>
            <span className="font-medium text-foreground tabular-nums">
              {conversation.messages.length}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Last interaction</span>
            <span className="font-medium text-foreground">
              {contact.lastInteractionAt}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Opt-in source</span>
            <span className="truncate max-w-[140px] font-medium text-foreground">
              {contact.optInSource}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

