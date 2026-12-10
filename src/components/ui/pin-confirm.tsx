// 21st.dev "Verification Code" (diarmuradi/verification-4), adapted for Rota:
// an icon tile, a title over one line of text, four PIN cells and one button. It asks for the
// PIN of the person doing something privileged (removing a flatmate, changing admins, handing
// the flat over, deleting). No resend link (a PIN isn't sent anywhere), Rota's own OTP cells
// instead of input-otp, and it sends itself once the fourth digit is in.
import { useId, useState, type ComponentType, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MessageLoading } from "@/components/ui/message-loading";
import { OtpInput } from "@/components/ui/otp-input";
import { cn } from "@/lib/utils";

export type PinConfirmProps = {
  icon: ComponentType<{ className?: string }>;
  title: string;
  text: ReactNode;
  confirmLabel: string;
  tone?: "default" | "danger";
  /** Runs with the PIN; return an error message to show under the cells, or null when it worked */
  onConfirm: (pin: string) => Promise<string | null>;
  onCancel?: () => void;
  cancelLabel?: string;
  /** Off while something else on the screen still needs an answer (e.g. who gets the flat) */
  disabled?: boolean;
  /** Puts the cursor in the PIN cells straight away (use it in dialogs) */
  autoFocus?: boolean;
  className?: string;
};

export function PinConfirm({
  icon: Icon,
  title,
  text,
  confirmLabel,
  tone = "default",
  onConfirm,
  onCancel,
  cancelLabel = "Cancel",
  disabled,
  autoFocus,
  className,
}: PinConfirmProps) {
  const id = useId();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (code = pin) => {
    if (code.length !== 4 || busy || disabled) return;
    setBusy(true);
    const err = await onConfirm(code);
    setBusy(false);
    if (err) {
      setError(err);
      setPin("");
    }
  };

  return (
    <form
      aria-label={title}
      className={cn("flex w-full flex-col items-center gap-5 text-foreground", className)}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-14 place-items-center rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,.5),0_6px_16px_-8px_rgba(40,24,60,.35)]",
          tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-[#ede7f8] text-[#4c2fd1] dark:bg-white/10 dark:text-[#c4b5fd]",
        )}
      >
        <Icon className="size-6" />
      </span>
      <div className="text-center">
        <h3 className="text-xl font-semibold tracking-tight text-balance">{title}</h3>
        <div className="mt-1 text-sm text-pretty text-muted-foreground">{text}</div>
      </div>
      <div className="flex flex-col items-center gap-2">
        <label htmlFor={`${id}-pin`} className="text-sm font-medium">
          Your 4-digit PIN
        </label>
        <OtpInput
          id={`${id}-pin`}
          length={4}
          mask
          value={pin}
          autoFocus={autoFocus}
          status={error ? "error" : "idle"}
          message={error ?? undefined}
          onValueChange={(v) => {
            setPin(v);
            setError(null);
          }}
          onComplete={(code) => void send(code)}
        />
      </div>
      <div className="flex w-full flex-col gap-2">
        <Button
          type="submit"
          size="lg"
          variant={tone === "danger" ? "destructive" : "default"}
          className="h-12 w-full"
          disabled={pin.length !== 4 || busy || disabled}
        >
          {busy ? <MessageLoading /> : confirmLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
        )}
      </div>
    </form>
  );
}
