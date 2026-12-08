// Based on the 21st "onboarding-form" component. Adapted for this app:
// - optional Upload button that opens a file picker (hidden when onUploadClick is not given)
// - optional second field: a 4-digit PIN in four boxes (21st OTP Input), with the number pad
// - optional hint under the first field
// - error line, footer slot, and MessageLoading instead of a spinner
import * as React from "react";
import { motion, type Variants } from "motion/react";
import { Upload, AtSign, Home, Hash } from "lucide-react";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MessageLoading } from "@/components/ui/message-loading";
import { OtpInput } from "@/components/ui/otp-input";

const ICONS = { at: AtSign, home: Home, hash: Hash } as const;

interface OnboardingFormProps {
  className?: string;
  imageSrc?: string;
  avatarSrc?: string | null;
  avatarFallback: React.ReactNode;
  avatarColor?: string;
  avatarTitle?: React.ReactNode;
  avatarHint?: React.ReactNode;
  title: string;
  description: React.ReactNode;
  inputPlaceholder: string;
  inputIcon?: keyof typeof ICONS;
  /** Rewrites what is typed, e.g. to upper-case an ID */
  inputFormat?: (value: string) => string;
  defaultValue?: string;
  /** Small line under the first field, e.g. what a username may contain */
  inputHint?: React.ReactNode;
  /** Shows a second, 4-digit PIN field with this label */
  pinPlaceholder?: string;
  buttonText: string;
  onUploadClick?: () => void;
  uploadText?: string;
  onSubmit: (value: string, pin: string) => void;
  onValueChange?: (value: string) => void;
  isSubmitting?: boolean;
  error?: string | null;
  footer?: React.ReactNode;
  /** Shown at the top of the card, above the title */
  header?: React.ReactNode;
  /** Shown under the field, e.g. a warning about what was typed */
  notice?: React.ReactNode;
}

const OnboardingForm = React.forwardRef<HTMLDivElement, OnboardingFormProps>(
  (
    {
      className,
      imageSrc,
      avatarSrc,
      avatarFallback,
      avatarColor,
      avatarTitle = "Your avatar",
      avatarHint = "PNG or JPG up to 10MB",
      title,
      description,
      inputPlaceholder,
      inputIcon = "at",
      inputFormat,
      inputHint,
      defaultValue = "",
      pinPlaceholder,
      buttonText,
      onUploadClick,
      uploadText = "Upload",
      onSubmit,
      onValueChange,
      isSubmitting = false,
      error,
      footer,
      header,
      notice,
    },
    ref
  ) => {
    const [username, setUsername] = React.useState(defaultValue);
    const [pin, setPin] = React.useState("");
    const Icon = ICONS[inputIcon];

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      onSubmit(username, pin);
    };

    const FADE_UP_ANIMATION_VARIANTS: Variants = {
      hidden: { opacity: 0, y: 10 },
      show: { opacity: 1, y: 0, transition: { type: "spring" } },
    };

    const ready = username.trim() && (!pinPlaceholder || pin.length === 4);

    return (
      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: {},
          show: {
            transition: {
              staggerChildren: 0.15,
            },
          },
        }}
        className={cn(
          "w-full max-w-md overflow-hidden rounded-[2rem] border bg-background/80 shadow-lg backdrop-blur-xl",
          className
        )}
        ref={ref}
      >
        {/* Decorative top image */}
        {imageSrc && (
          <motion.div variants={FADE_UP_ANIMATION_VARIANTS}>
            <img src={imageSrc} alt="" className="h-36 w-full object-cover sm:h-44" />
          </motion.div>
        )}

        <div className="space-y-6 p-6 text-center sm:p-8">
          {header && <motion.div variants={FADE_UP_ANIMATION_VARIANTS}>{header}</motion.div>}
          {/* Main title and description */}
          <motion.div variants={FADE_UP_ANIMATION_VARIANTS} className="space-y-2">
            <h1 className="text-[1.75rem] font-semibold tracking-tight text-foreground">{title}</h1>
            <p className="text-muted-foreground">{description}</p>
          </motion.div>

          {/* Avatar section */}
          <motion.div
            variants={FADE_UP_ANIMATION_VARIANTS}
            className="flex items-center justify-between gap-3 rounded-2xl border bg-background/50 p-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-12">
                {avatarSrc && <AvatarImage src={avatarSrc} alt="" className="object-cover" />}
                <AvatarFallback className={cn(avatarColor && "font-semibold text-white")} style={{ background: avatarColor }}>
                  {avatarFallback}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 text-left">
                <p className="truncate font-medium text-sm text-foreground">{avatarTitle}</p>
                <p className="text-xs text-muted-foreground">{avatarHint}</p>
              </div>
            </div>
            {onUploadClick && (
              <Button type="button" variant="outline" size="sm" onClick={onUploadClick}>
                <Upload className="mr-2 h-4 w-4" />
                {uploadText}
              </Button>
            )}
          </motion.div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Main input */}
            <motion.div variants={FADE_UP_ANIMATION_VARIANTS} className="space-y-3">
              <div className="relative">
                <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="username"
                  placeholder={inputPlaceholder}
                  className="pl-9 h-12 text-base"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => {
                    const v = inputFormat ? inputFormat(e.target.value) : e.target.value;
                    setUsername(v);
                    onValueChange?.(v);
                  }}
                  required
                />
              </div>
              {inputHint && <p className="-mt-1 px-1 text-left text-xs text-muted-foreground">{inputHint}</p>}
              {pinPlaceholder && (
                <div className="flex flex-col items-center gap-2 pt-1">
                  <label htmlFor="pin" className="text-sm font-medium text-foreground">{pinPlaceholder}</label>
                  <OtpInput id="pin" length={4} mask value={pin} onValueChange={setPin} />
                </div>
              )}
              {notice}
              {error && <p role="alert" className="text-left text-sm text-destructive">{error}</p>}
            </motion.div>

            {/* Submit button */}
            <motion.div variants={FADE_UP_ANIMATION_VARIANTS}>
              <Button type="submit" className="w-full h-12 text-base" disabled={isSubmitting || !ready}>
                {isSubmitting ? <MessageLoading className="text-primary-foreground" /> : buttonText}
              </Button>
            </motion.div>
          </form>
          {footer}
        </div>
      </motion.div>
    );
  }
);

OnboardingForm.displayName = "OnboardingForm";

export { OnboardingForm };
