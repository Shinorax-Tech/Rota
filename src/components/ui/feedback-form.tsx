// 21st.dev "Feedback Dialog" (syeddhasnainn/feedback-dialog, Pasta UI): the reason picker
// with an optional note. Adapted for Rota's delete-account step: only the form part (no
// thumbs up/down toolbar), lucide icons instead of Solar, Rota's own Button and Textarea,
// nothing is required, and "Skip" carries on without an answer.
import { useId } from "react";
import { Check, MessageSquareHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type FeedbackFormProps = {
  title: string;
  text: string;
  reasons: string[];
  reason?: string;
  onReasonChange: (reason: string | undefined) => void;
  comment: string;
  onCommentChange: (comment: string) => void;
  /** Carries on with whatever was picked or typed (maybe nothing) */
  onContinue: () => void;
  onSkip?: () => void;
  continueLabel?: string;
  placeholder?: string;
  className?: string;
};

export function FeedbackForm({
  title,
  text,
  reasons,
  reason,
  onReasonChange,
  comment,
  onCommentChange,
  onContinue,
  onSkip,
  continueLabel = "Continue",
  placeholder = "Anything we could have done better?",
  className,
}: FeedbackFormProps) {
  const commentId = useId();
  return (
    <form
      data-slot="feedback-form"
      className={cn(
        "rounded-[1.25rem] bg-card p-5 text-sm text-muted-foreground shadow-[0_0_0_0.5px_rgb(0_0_0/0.088),0_3px_6px_-2px_rgb(0_0_0/0.02),0_1px_1px_0_rgb(0_0_0/0.04)] transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0 dark:shadow-[0_0_0_0.5px_rgb(255_255_255/0.088)]",
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault();
        onContinue();
      }}
    >
      <header className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-foreground/6 text-muted-foreground">
          <MessageSquareHeart className="size-4" aria-hidden />
        </span>
        <div>
          <h3 className="text-[15px] leading-6 font-medium text-foreground">{title}</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{text}</p>
        </div>
      </header>

      <fieldset className="mt-5">
        <legend className="sr-only">Why are you leaving?</legend>
        <div className="flex flex-wrap gap-1.5">
          {reasons.map((item) => {
            const selected = reason === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => onReasonChange(selected ? undefined : item)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] leading-4 font-medium transition-[background-color,color,scale] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100",
                  selected ? "bg-primary text-primary-foreground" : "bg-foreground/6 text-foreground/80 hover:bg-foreground/10",
                )}
              >
                {selected && <Check className="-ml-0.5 size-3.5" aria-hidden />}
                {item}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="mt-5 block text-sm leading-5 font-medium text-foreground/85" htmlFor={commentId}>
        Add a note <span className="font-normal text-muted-foreground/70">· Optional</span>
      </label>
      <Textarea
        id={commentId}
        className="mt-2 min-h-20 resize-none rounded-[12px] border-0 bg-foreground/4 px-3 py-2.5 text-base shadow-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:text-sm"
        maxLength={1000}
        value={comment}
        placeholder={placeholder}
        onChange={(e) => onCommentChange(e.target.value)}
      />

      <div className="mt-4 flex items-center justify-end gap-2">
        {onSkip && (
          <Button type="button" variant="ghost" className="rounded-full" onClick={onSkip}>
            Skip
          </Button>
        )}
        <Button type="submit" className="rounded-full px-4">
          {continueLabel}
        </Button>
      </div>
    </form>
  );
}
