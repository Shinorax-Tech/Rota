"use client";

// 21st.dev "Scroll Area 6" chat: only its message section, wired to Rota's flat chat.
// Each group of messages ends with a small row: avatar, name, time and a ⋯ for more
// options, with your own messages on the right. Rota adds day separators, grouping of quick follow-ups,
// reactions under the bubble, an "edited" mark, and press-and-hold for actions.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { format, isSameDay, isToday, isYesterday } from "date-fns";
import { MoreHorizontalIcon } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type ListMessage = {
  id: string;
  authorId: string | null;
  body: string;
  createdAt: string;
  edited: boolean;
  pending?: boolean;
  /** Has a photo attached */
  hasPhoto?: boolean;
};

export type ListPerson = { name: string; color: string; avatarUrl: string | null };

export type ListReaction = { emoji: string; count: number; mine: boolean; names: string[] };

type MessageListProps = {
  messages: ListMessage[];
  meId?: string;
  person: (id: string | null) => ListPerson;
  reactionsFor: (messageId: string) => ListReaction[];
  onToggleReaction: (messageId: string, emoji: string) => void;
  /** Press and hold (or right-click) a message */
  onOpenActions: (message: ListMessage) => void;
  /** Shown instead of messages (loading, empty, not switched on) */
  placeholder?: ReactNode;
  /** Draws a message's photo (a thumbnail that opens full-screen) */
  renderPhoto?: (message: ListMessage) => ReactNode;
  /** Briefly shows a faint "more options" label next to this message's ⋯ */
  hintId?: string;
  className?: string;
};

const dayLabel = (d: Date) => (isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEEE, d MMMM"));
/** Quick follow-ups from the same person (same day, within 5 minutes) share one header */
const sameGroup = (a?: ListMessage, b?: ListMessage) =>
  !!a &&
  !!b &&
  a.authorId === b.authorId &&
  isSameDay(new Date(a.createdAt), new Date(b.createdAt)) &&
  Date.parse(b.createdAt) - Date.parse(a.createdAt) < 5 * 60 * 1000;

export default function MessageList({
  messages,
  meId,
  person,
  reactionsFor,
  onToggleReaction,
  onOpenActions,
  placeholder,
  hintId,
  renderPhoto,
  className,
}: MessageListProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const press = useRef<number>(undefined);
  /** The press turned into a hold, so the tap that ends it shouldn't open a photo */
  const held = useRef(false);
  const lastId = messages.at(-1)?.id;
  const lastMine = messages.at(-1)?.authorId === meId;

  const viewport = () => scrollAreaRef.current?.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement | null;
  const scrollToBottom = (smooth = false) => {
    const v = viewport();
    if (v) v.scrollTo({ top: v.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };

  // Follow new messages while you're at the bottom, and always after you send one
  useLayoutEffect(() => {
    if (atBottom.current || lastMine) scrollToBottom(!!lastId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, messages.length]);

  // Start at the newest message, and stay there while avatars and fonts load
  useEffect(() => {
    scrollToBottom();
    const t = setTimeout(() => scrollToBottom(), 100);
    const v = viewport();
    const onScroll = () => {
      if (v) atBottom.current = v.scrollHeight - v.scrollTop - v.clientHeight < 48;
    };
    v?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      v?.removeEventListener("scroll", onScroll);
    };
  }, []);

  const holdStart = (m: ListMessage) => {
    window.clearTimeout(press.current);
    held.current = false;
    press.current = window.setTimeout(() => {
      held.current = true;
      navigator.vibrate?.(10);
      onOpenActions(m);
    }, 450);
  };
  const holdEnd = () => window.clearTimeout(press.current);

  return (
    <div className={cn("relative min-h-0 flex-1 overflow-hidden rounded-3xl border bg-card", className)}>
      <div ref={scrollAreaRef} className="h-full">
        <ScrollArea className="h-full">
          {placeholder ?? (
            <div className="space-y-1 p-4 pb-10">
              {messages.map((msg, i) => {
                const prev = messages[i - 1];
                const at = new Date(msg.createdAt);
                const newDay = !prev || !isSameDay(new Date(prev.createdAt), at);
                const first = !sameGroup(prev, msg);
                const last = !sameGroup(msg, messages[i + 1]);
                const isOwn = msg.authorId === meId;
                const who = person(msg.authorId);
                const reactions = reactionsFor(msg.id);

                return (
                  <div key={msg.id}>
                    {newDay && <p className="py-3 text-center text-xs font-medium text-muted-foreground">{dayLabel(at)}</p>}
                    <div className={cn("flex max-w-[85%] min-w-0 flex-col gap-1", isOwn ? "ml-auto items-end" : "items-start", first && !newDay && "pt-2")}>
                      <div
                        role="button"
                        tabIndex={msg.pending ? -1 : 0}
                        aria-label={`Message from ${isOwn ? "you" : who.name}. Press and hold for options.`}
                        className={cn(
                          "rounded-2xl text-[0.95rem] break-words whitespace-pre-wrap select-none [-webkit-touch-callout:none]",
                          msg.hasPhoto ? "p-1" : "px-3 py-2",
                          isOwn ? "bg-primary text-primary-foreground" : "border bg-background",
                          msg.pending && "opacity-60",
                        )}
                        onClickCapture={(e) => {
                          if (held.current) {
                            held.current = false;
                            e.stopPropagation();
                            e.preventDefault();
                          }
                        }}
                        onPointerDown={msg.pending ? undefined : () => holdStart(msg)}
                        onPointerUp={holdEnd}
                        onPointerLeave={holdEnd}
                        onPointerCancel={holdEnd}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          holdEnd();
                          if (!msg.pending) onOpenActions(msg);
                        }}
                        onKeyDown={(e) => {
                          if ((e.key === "Enter" || e.key === " ") && !msg.pending) {
                            e.preventDefault();
                            onOpenActions(msg);
                          }
                        }}
                      >
                        {msg.hasPhoto && renderPhoto?.(msg)}
                        {(msg.body || msg.edited) && (
                          <div className={cn(msg.hasPhoto && "px-2 pt-1.5 pb-1")}>
                            {msg.body}
                            {msg.edited && <span className={cn("ml-1.5 text-[0.7rem]", isOwn ? "text-primary-foreground/60" : "text-muted-foreground")}>edited</span>}
                          </div>
                        )}
                      </div>
                      {reactions.length > 0 && (
                        <div className={cn("flex flex-wrap gap-1", isOwn && "justify-end")}>
                          {reactions.map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              title={r.names.join(", ")}
                              aria-label={`${r.emoji} ${r.count}${r.mine ? ", including you. Tap to remove yours" : ". Tap to add yours"}`}
                              aria-pressed={r.mine}
                              onClick={() => onToggleReaction(msg.id, r.emoji)}
                              className={cn(
                                "flex h-7 items-center gap-1 rounded-full border px-2 text-xs transition-colors",
                                r.mine ? "border-[#b79cff] bg-[#efe9ff] text-[#1a1420]" : "bg-background text-muted-foreground",
                              )}
                            >
                              <span className="text-sm leading-none">{r.emoji}</span>
                              {r.count > 1 && <span className="font-medium">{r.count}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                      {last && (
                        <div className={cn("flex items-center gap-1.5 pb-1 text-xs", isOwn && "flex-row-reverse")}>
                          <Avatar className="size-5 shrink-0">
                            {who.avatarUrl && <AvatarImage src={who.avatarUrl} alt="" className="object-cover" />}
                            <AvatarFallback className="text-[0.6rem] font-semibold text-white" style={{ background: who.color }}>
                              {who.name.slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{isOwn ? "You" : who.name}</span>
                          <span className="text-muted-foreground">{msg.pending ? "Sending…" : format(at, "HH:mm")}</span>
                          {!msg.pending && (
                            <span className={cn("relative flex items-center", isOwn && "flex-row-reverse")}>
                              <button
                                type="button"
                                aria-label={isOwn ? "More options: react, copy, edit or delete" : "More options: react or copy"}
                                onClick={() => onOpenActions(msg)}
                                className="-my-1 grid size-6 place-items-center rounded-full text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground active:bg-muted"
                              >
                                <MoreHorizontalIcon className="size-4" />
                              </button>
                              {hintId === msg.id && (
                                <span aria-hidden className="pointer-events-none animate-[rota-hint_5s_ease-in-out_forwards] text-[0.7rem] whitespace-nowrap text-muted-foreground/70 opacity-0">
                                  more options
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>
      <div className="pointer-events-none absolute right-0 bottom-0 left-0 z-10 h-6 bg-linear-to-t from-card to-transparent" />
    </div>
  );
}
