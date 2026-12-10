// 21st.dev "Team Invitation Alert" (arihantcodes_1f7b8c4d/alert-2), adapted for Rota:
// a flatmate asks you to take their chore this week. next/image swapped for a plain avatar.
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/app/member-avatar";
import { MessageLoading } from "@/components/ui/message-loading";
import { cn } from "@/lib/utils";
import { Check, X } from "lucide-react";

export interface Alert02Props {
  person?: { name: string; color: string; avatarUrl?: string | null };
  title: string;
  text: React.ReactNode;
  meta?: string;
  busy?: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
  acceptLabel?: string;
  declineLabel?: string;
  className?: string;
}

export default function Alert02({ person, title, text, meta, busy, onAccept, onDecline, acceptLabel = "Accept", declineLabel = "Decline", className }: Alert02Props) {
  return (
    <Alert className={cn("relative rounded-[1.75rem] border border-[#f9a8d4]/50 bg-white p-4 shadow-[0_1px_6px_0_rgba(0,0,0,0.03)] dark:bg-card", className)}>
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 shrink-0">
          <MemberAvatar member={person} className="size-10" />
          <div className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-[#ffc94d] ring-2 ring-white dark:ring-card" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1c1626]">{title}</p>
          <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">{text}</p>
        </div>

        <div className="flex items-center gap-1.5">
          {busy ? (
            <MessageLoading />
          ) : (
            <>
              {onDecline && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-10 w-10 rounded-full p-0 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-zinc-500"
                  aria-label={declineLabel}
                  onClick={onDecline}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
              {onAccept && (
                <Button size="sm" className="h-10 w-10 rounded-full bg-[#1c1626] p-0 text-white hover:bg-[#1c1626]/90" aria-label={acceptLabel} onClick={onAccept}>
                  <Check className="h-4 w-4" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {meta && (
        <div className="mt-2 ml-13">
          <p className="text-[12px] text-zinc-400 dark:text-zinc-500">{meta}</p>
        </div>
      )}
    </Alert>
  );
}
