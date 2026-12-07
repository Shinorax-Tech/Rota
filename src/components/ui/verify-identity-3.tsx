// 21st.dev "Push Approval Card" (felipemenezes098/verify-identity-3), adapted for Rota:
// it asks to turn on push reminders instead of approving a sign-in.
import { Bell, Check, Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageLoading } from "@/components/ui/message-loading";
import { cn } from "@/lib/utils";

export interface VerifyIdentity3Props {
  title?: string;
  /** Short explanation under the title */
  text: React.ReactNode;
  /** Status line in the grey pill */
  status: React.ReactNode;
  /** Shows the loading dots in the status pill (e.g. while the browser prompt is open) */
  waiting?: boolean;
  done?: boolean;
  actionLabel: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function VerifyIdentity3({
  title = "Turn on reminders",
  text,
  status,
  waiting,
  done,
  actionLabel,
  onAction,
  actionDisabled,
  dismissLabel = "Not now",
  onDismiss,
  className,
}: VerifyIdentity3Props) {
  return (
    <Card className={cn("blob blob-sun rounded-[1.75rem] border-0 py-5 shadow-none", className)}>
      <CardHeader className="flex flex-col items-center text-center">
        <div className="relative mb-2 flex size-16 items-center justify-center rounded-2xl bg-white/70">
          <Smartphone className="size-7 text-[#1c1626]" />
          <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border-2 border-[#fff3c4] bg-[#1c1626]">
            {done ? <Check className="size-3.5 text-white" /> : <Bell className="size-3 text-[#ffc94d]" />}
          </span>
        </div>
        <CardTitle className="text-lg">{title}</CardTitle>
        <p className="text-sm text-balance text-[#1c1626]/70">{text}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/60 p-3">
          {waiting ? <MessageLoading /> : <span className={cn("size-1.5 rounded-full", done ? "bg-emerald-500" : "animate-pulse bg-[#f28c0f]")} />}
          <span className="text-xs text-[#1c1626]/70">{status}</span>
        </div>
        {!done && (
          <Button size="lg" className="h-12 w-full bg-[#1c1626] text-white hover:bg-[#1c1626]/90" disabled={actionDisabled} onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </CardContent>

      {onDismiss && (
        <CardFooter className="justify-center">
          <button type="button" onClick={onDismiss} className="text-xs text-[#1c1626]/60 underline-offset-2 hover:underline">
            {dismissLabel}
          </button>
        </CardFooter>
      )}
    </Card>
  );
}

export default VerifyIdentity3;
