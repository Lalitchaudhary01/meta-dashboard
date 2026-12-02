"use client";

import { useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Image as ImageIcon,
  MailOpen,
  Mic,
  MoreHorizontal,
  PanelRightOpen,
  Paperclip,
  Reply,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Sparkles,
  X,
} from "lucide-react";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { WHATSAPP_TEMPLATES } from "@/config/crm-demo-data";
import { inboxMessageSchema } from "@/schemas/inbox";
import { renderTemplateBody } from "@/services/campaigns.service";
import { formatFullPhone } from "@/services/contacts.service";
import { getServiceWindowStatus } from "@/services/inbox.service";
import { cn } from "@/lib/utils";
import type {
  Contact,
  Conversation,
  InboxMessage,
  MessageAttachment,
  WhatsAppTemplate,
} from "@/types/crm";

const EMOJI_PRESETS = ["👋", "✅", "🙏", "📦", "🎉", "⏱️", "📄", "👍"] as const;

interface ChatWindowPanelProps {
  conversation: Conversation | null;
  contact: Contact | null;
  onBackToList?: () => void;
  onOpenCustomerDrawer?: () => void;
  onSendMessage: (params: {
    text: string;
    attachment?: MessageAttachment;
    templateName?: string;
    replyTo?: InboxMessage["replyTo"];
  }) => void;
  onMarkUnread: () => void;
  onArchive: () => void;
  onToggleClosed: () => void;
}

export function ChatWindowPanel({
  conversation,
  contact,
  onBackToList,
  onOpenCustomerDrawer,
  onSendMessage,
  onMarkUnread,
  onArchive,
  onToggleClosed,
}: ChatWindowPanelProps) {
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<InboxMessage | null>(null);
  const [pendingAttachment, setPendingAttachment] =
    useState<MessageAttachment | null>(null);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);

  const serviceWindow = useMemo(
    () =>
      conversation
        ? getServiceWindowStatus(conversation.lastCustomerMessageAt)
        : null,
    [conversation]
  );

  const visibleMessages = useMemo(() => {
    if (!conversation) return [];
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return conversation.messages;
    return conversation.messages.filter((m) =>
      m.text.toLowerCase().includes(q)
    );
  }, [conversation, inChatQuery]);

  if (!conversation || !contact) {
    return (
      <section className="flex h-full flex-col items-center justify-center bg-background/40 p-8 text-center">
        <p className="text-sm font-medium text-foreground">
          Select a conversation
        </p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          Choose a WhatsApp thread on the left to inspect messages, customer
          context, and demo replies.
        </p>
      </section>
    );
  }

  const isClosed = conversation.status === "closed";
  const windowExpired = serviceWindow ? !serviceWindow.isOpen : false;

  function handleSend() {
    if (windowExpired && !pendingAttachment) {
      setComposerError(
        "24-hour window expired. Select an approved WhatsApp template to re-engage."
      );
      return;
    }

    if (!pendingAttachment) {
      const parsed = inboxMessageSchema.safeParse({ text: composerText });
      if (!parsed.success) {
        setComposerError(parsed.error.issues[0]?.message ?? "Invalid message");
        return;
      }
    }

    onSendMessage({
      text: composerText.trim(),
      attachment: pendingAttachment ?? undefined,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderName: replyTarget.senderName,
            snippet: replyTarget.text.slice(0, 72),
          }
        : undefined,
    });

    setComposerText("");
    setComposerError(null);
    setReplyTarget(null);
    setPendingAttachment(null);
  }

  function handleSendTemplate(template: WhatsAppTemplate) {
    const rendered = renderTemplateBody(
      template,
      {
        "1": contact?.name ?? "Customer",
        "2": "ConnectFlow",
        "3": "Dec 5",
      },
      contact ?? undefined
    );
    onSendMessage({
      text: rendered,
      templateName: template.name,
    });
    setTemplateDialogOpen(false);
    setComposerError(null);
  }

  function attachDemoFile(type: MessageAttachment["type"]) {
    const samples: Record<MessageAttachment["type"], MessageAttachment> = {
      image: {
        type: "image",
        fileName: "winter-catalog-preview.png",
        fileSize: "1.4 MB",
      },
      document: {
        type: "document",
        fileName: "Order-Summary-2026.pdf",
        fileSize: "312 KB",
      },
      audio: {
        type: "audio",
        fileName: "voice-note-00m18s.ogg",
        fileSize: "94 KB",
      },
    };
    setPendingAttachment(samples[type]);
    setComposerError(null);
  }

  let lastDateLabel = "";

  return (
    <section
      aria-label="Active chat window"
      className="flex h-full min-w-0 flex-col bg-background/35"
    >
      {/* Chat header */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBackToList ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBackToList}
              aria-label="Back to conversations"
              className="h-8 w-8 lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          ) : null}

          <ContactAvatar
            name={contact.name}
            size="md"
            online={conversation.isOnline}
          />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[13.5px] font-semibold text-foreground">
                {contact.name}
              </h2>
              <StatusBadge
                label={isClosed ? "Closed" : "Demo Mode"}
                tone={isClosed ? "neutral" : "info"}
                withDot={!isClosed}
              />
            </div>
            <p className="truncate text-[11.5px] text-muted-foreground">
              {formatFullPhone(contact.countryCode, contact.phone)} ·{" "}
              {conversation.lastSeenLabel}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setInChatSearchOpen((prev) => !prev)}
            aria-label="Search within conversation"
            className={cn("h-8 w-8", inChatSearchOpen && "bg-accent text-foreground")}
          >
            <Search className="h-4 w-4" strokeWidth={1.75} />
          </Button>

          {onOpenCustomerDrawer ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenCustomerDrawer}
              aria-label="Open customer profile panel"
              className="h-8 w-8 xl:hidden"
            >
              <PanelRightOpen className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Conversation actions"
                className="h-8 w-8"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={onMarkUnread} className="text-xs">
                <MailOpen className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Mark as unread</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onToggleClosed} className="text-xs">
                {isClosed ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Reopen conversation</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Close conversation</span>
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onArchive} className="text-xs">
                <Archive className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Archive conversation</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* In-conversation search bar */}
      {inChatSearchOpen ? (
        <div className="flex items-center gap-2 border-b border-border bg-card px-4 py-2">
          <Search className="h-3.5 w-3.5 text-tertiary" />
          <Input
            autoFocus
            value={inChatQuery}
            onChange={(e) => setInChatQuery(e.target.value)}
            placeholder="Search messages in this thread..."
            className="h-7 border-0 bg-transparent px-1 text-xs focus-visible:ring-0"
          />
          {inChatQuery ? (
            <button
              type="button"
              onClick={() => setInChatQuery("")}
              className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}

      {/* WhatsApp Business 24-hour customer service window banner */}
      {serviceWindow ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-[11.5px]",
            serviceWindow.isOpen
              ? "bg-primary-light/50 text-primary-light-foreground"
              : "bg-warning-soft/70 text-amber-900 dark:text-amber-200"
          )}
        >
          <span className="flex items-center gap-1.5 font-medium">
            {serviceWindow.isOpen ? (
              <Clock className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{serviceWindow.label}</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] opacity-80">
              Demo simulation · not sent to live Meta API
            </span>
            {!serviceWindow.isOpen ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTemplateDialogOpen(true)}
                className="h-6 bg-card px-2 text-[11px]"
              >
                Use Template
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Messages history */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <p className="text-xs font-medium text-foreground">
              {inChatQuery
                ? "No messages match your search"
                : "No messages in this demo thread yet"}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {inChatQuery
                ? "Try another keyword."
                : "Send a template or message below to preview the chat flow."}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const showDateSeparator = msg.dateLabel !== lastDateLabel;
            lastDateLabel = msg.dateLabel;
            const isOutbound = msg.direction === "outbound";

            return (
              <div key={msg.id} className="space-y-3">
                {showDateSeparator ? (
                  <div className="flex items-center justify-center">
                    <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[10.5px] font-medium text-tertiary">
                      {msg.dateLabel}
                    </span>
                  </div>
                ) : null}

                <div
                  className={cn(
                    "group flex items-end gap-2",
                    isOutbound ? "justify-end" : "justify-start"
                  )}
                >
                  {isOutbound ? (
                    <button
                      type="button"
                      onClick={() => setReplyTarget(msg)}
                      aria-label="Reply to message"
                      className="rounded p-1 text-tertiary opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100 cursor-pointer"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                  ) : null}

                  <div
                    className={cn(
                      "max-w-[82%] sm:max-w-[70%] rounded-[10px] border px-3.5 py-2.5 text-[13px] leading-relaxed",
                      isOutbound
                        ? "border-emerald-200/80 bg-primary-light text-foreground dark:border-emerald-800/50"
                        : "border-border bg-card text-foreground"
                    )}
                  >
                    {msg.templateName ? (
                      <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-medium text-primary">
                        <Sparkles className="h-3 w-3" />
                        <span>Template: {msg.templateName}</span>
                      </div>
                    ) : null}

                    {msg.replyTo ? (
                      <div className="mb-2 rounded border-l-2 border-primary bg-background/70 px-2.5 py-1.5 text-[11px]">
                        <p className="font-medium text-foreground">
                          {msg.replyTo.senderName}
                        </p>
                        <p className="truncate text-muted-foreground">
                          {msg.replyTo.snippet}
                        </p>
                      </div>
                    ) : null}

                    {msg.attachment ? (
                      <div className="mb-2 flex items-center gap-2.5 rounded-md border border-border bg-background/80 px-2.5 py-2 text-xs">
                        {msg.attachment.type === "image" ? (
                          <ImageIcon className="h-4 w-4 shrink-0 text-primary" />
                        ) : msg.attachment.type === "audio" ? (
                          <Mic className="h-4 w-4 shrink-0 text-primary" />
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {msg.attachment.fileName}
                          </p>
                          <p className="text-[10.5px] text-tertiary">
                            {msg.attachment.fileSize} · Demo attachment
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {msg.text ? <p className="whitespace-pre-wrap">{msg.text}</p> : null}

                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-tertiary tabular-nums">
                      <span>{msg.timestamp}</span>
                      {isOutbound ? (
                        msg.status === "read" ? (
                          <CheckCheck
                            aria-label="Read"
                            className="h-3 w-3 text-blue-500"
                          />
                        ) : msg.status === "delivered" ? (
                          <CheckCheck
                            aria-label="Delivered"
                            className="h-3 w-3 text-tertiary"
                          />
                        ) : (
                          <Check
                            aria-label="Sent"
                            className="h-3 w-3 text-tertiary"
                          />
                        )
                      ) : null}
                    </div>
                  </div>

                  {!isOutbound ? (
                    <button
                      type="button"
                      onClick={() => setReplyTarget(msg)}
                      aria-label="Reply to message"
                      className="rounded p-1 text-tertiary opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100 cursor-pointer"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border bg-card p-3">
        {isClosed ? (
          <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              This conversation is closed. Reopen it to send messages.
            </span>
            <Button size="sm" variant="outline" onClick={onToggleClosed}>
              Reopen
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {replyTarget ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    Replying to {replyTarget.senderName}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {replyTarget.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="rounded p-1 text-tertiary hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {pendingAttachment ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-primary-light/50 px-3 py-1.5 text-xs">
                <span className="truncate font-medium text-foreground">
                  Attached ({pendingAttachment.type}): {pendingAttachment.fileName}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({pendingAttachment.fileSize})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  aria-label="Remove attachment"
                  className="rounded p-1 text-tertiary hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <Textarea
              value={composerText}
              onChange={(event) => {
                setComposerText(event.target.value);
                if (composerError) setComposerError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSend();
                }
              }}
              disabled={windowExpired}
              placeholder={
                windowExpired
                  ? "24-hour customer service window closed. Select an approved template below."
                  : "Type a WhatsApp demo reply... (Enter to send)"
              }
              rows={2}
              className="min-h-[60px] resize-none text-[13px]"
            />

            {composerError ? (
              <p className="text-[11.5px] text-danger">{composerError}</p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {/* Emoji picker */}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={windowExpired}
                      aria-label="Insert emoji"
                      className="h-8 w-8"
                    >
                      <Smile className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-52 p-2">
                    <div className="grid grid-cols-4 gap-1">
                      {EMOJI_PRESETS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() =>
                            setComposerText((prev) => `${prev}${emoji}`)
                          }
                          className="rounded p-1.5 text-base hover:bg-accent cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Attachment menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={windowExpired}
                      aria-label="Attach media"
                      className="h-8 w-8"
                    >
                      <Paperclip className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-44">
                    <DropdownMenuItem
                      onClick={() => attachDemoFile("image")}
                      className="text-xs"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Image attachment</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => attachDemoFile("document")}
                      className="text-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Document (PDF)</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => attachDemoFile("audio")}
                      className="text-xs"
                    >
                      <Mic className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Audio clip</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTemplateDialogOpen(true)}
                  className="h-8 gap-1.5 px-2.5 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Templates</span>
                </Button>
              </div>

              <Button
                size="sm"
                onClick={handleSend}
                disabled={windowExpired}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send (Demo)</span>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Template selector dialog */}
      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Select Approved WhatsApp Template</DialogTitle>
            <DialogDescription>
              Approved Meta templates can initiate conversations outside the
              24-hour customer service window (simulated in Demo Mode).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {WHATSAPP_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-lg border border-border bg-background p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {tpl.name}
                  </span>
                  <StatusBadge label={tpl.category} tone="info" withDot={false} />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {renderTemplateBody(
                    tpl,
                    { "1": contact.name, "2": "ConnectFlow", "3": "Dec 5" },
                    contact
                  )}
                </p>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => handleSendTemplate(tpl)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Send Template (Demo)
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

