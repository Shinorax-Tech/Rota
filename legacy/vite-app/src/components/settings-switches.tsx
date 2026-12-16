"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AtSign, Bell, BellOff, Check, MessageCircle, Megaphone, ShieldCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { MessageLoading } from "@/components/ui/message-loading";

export type EmailFrequency = "Instant" | "Daily" | "Weekly";

export interface NotificationSetting {
  id: string;
  title: string;
  description: string;
  icon?: LucideIcon;
  /** Tailwind classes for the icon tile. */
  tint?: string;
  enabled: boolean;
}

export interface SettingsValue {
  master: boolean;
  frequency: EmailFrequency;
  settings: Record<string, boolean>;
}

export interface SettingsSwitchesProps {
  title?: string;
  description?: string;
  settings?: NotificationSetting[];
  masterEnabled?: boolean;
  frequency?: EmailFrequency;
  /** Called with the values when Save is tapped. Return an error message to keep the changes unsaved. */
  onSave?: (value: SettingsValue) => Promise<string | void> | string | void;
  /** Hide the email frequency row (Rota only sends push reminders). */
  showFrequency?: boolean;
  /** Text under the title while the master switch is off. */
  pausedText?: string;
  className?: string;
}

const DEFAULT_SETTINGS: NotificationSetting[] = [
  {
    id: "mentions",
    title: "Mentions & replies",
    description: "When someone @mentions you or replies",
    icon: AtSign,
    tint: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400",
    enabled: true,
  },
  {
    id: "messages",
    title: "Direct messages",
    description: "New messages from teammates",
    icon: MessageCircle,
    tint: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    enabled: true,
  },
  {
    id: "product",
    title: "Product updates",
    description: "Release notes and new features",
    icon: Megaphone,
    tint: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    enabled: false,
  },
  {
    id: "security",
    title: "Security alerts",
    description: "Sign-ins from new devices",
    icon: ShieldCheck,
    tint: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    enabled: true,
  },
];

const FREQUENCIES: EmailFrequency[] = ["Instant", "Daily", "Weekly"];

export interface SoftSwitchProps {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  size?: "sm" | "md";
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

export function SoftSwitch({ checked, onCheckedChange, disabled, size = "md", ...aria }: SoftSwitchProps) {
  const dims = size === "md" ? { w: "w-11", h: "h-6", knob: "h-5 w-5", travel: 20 } : { w: "w-9", h: "h-5", knob: "h-4 w-4", travel: 16 };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      {...aria}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-300",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900",
        "disabled:cursor-not-allowed",
        dims.w,
        dims.h,
        checked
          ? "bg-[#1c1626] shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]"
          : "bg-zinc-200 shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)] dark:bg-zinc-700",
        disabled && "opacity-50",
      )}
    >
      <motion.span
        initial={false}
        animate={{ x: checked ? dims.travel : 0 }}
        whileTap={disabled ? undefined : { scaleX: 1.15 }}
        transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn(
          "block rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.18),0_1px_1px_rgba(0,0,0,0.06)]",
          dims.knob,
        )}
      />
    </button>
  );
}

export function SettingsSwitches({
  title = "Notifications",
  description = "Choose what you hear about and how often.",
  settings: initialSettings = DEFAULT_SETTINGS,
  masterEnabled = true,
  frequency: initialFrequency = "Daily",
  onSave,
  showFrequency = true,
  pausedText = "All notifications are paused.",
  className,
}: SettingsSwitchesProps) {
  const initial = useMemo<SettingsValue>(
    () => ({
      master: masterEnabled,
      frequency: initialFrequency,
      settings: Object.fromEntries(initialSettings.map((s) => [s.id, s.enabled])),
    }),
    [initialSettings, masterEnabled, initialFrequency],
  );
  const [saved, setSaved] = useState<SettingsValue>(initial);
  const [value, setValue] = useState<SettingsValue>(initial);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  // Follow new values from the parent (e.g. reminders turned on elsewhere) while nothing is being edited
  useEffect(() => {
    setSaved(initial);
    setValue((v) => (saveState === "idle" && JSON.stringify(v) === JSON.stringify(saved) ? initial : v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  const timer = useRef<number | undefined>(undefined);
  const uid = useId();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const dirty =
    value.master !== saved.master ||
    value.frequency !== saved.frequency ||
    Object.keys(value.settings).some((k) => value.settings[k] !== saved.settings[k]);

  const changedCount =
    (value.master !== saved.master ? 1 : 0) +
    (value.frequency !== saved.frequency ? 1 : 0) +
    Object.keys(value.settings).filter((k) => value.settings[k] !== saved.settings[k]).length;

  const update = (patch: Partial<SettingsValue>) => {
    setValue((v) => ({ ...v, ...patch }));
    if (saveState === "saved") setSaveState("idle");
  };

  // Runs straight from the tap, so the browser lets onSave ask for notification permission
  const save = async () => {
    setSaveState("saving");
    setError(null);
    window.clearTimeout(timer.current);
    const problem = await onSave?.(value);
    if (problem) {
      setError(problem);
      setSaveState("idle");
      return;
    }
    setSaved(value);
    setSaveState("saved");
    timer.current = window.setTimeout(() => setSaveState("idle"), 1600);
  };

  const activeCount = Object.values(value.settings).filter(Boolean).length;

  return (
    <div
      className={cn(
        "w-full rounded-[1.75rem] border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-card",
        "dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/40",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-colors",
            value.master
              ? "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              : "border-zinc-200 bg-zinc-100 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-500",
          )}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={value.master ? "on" : "off"}
              initial={{ rotate: -30, scale: 0.6, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 30, scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 26 }}
            >
              {value.master ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="min-w-0 flex-1">
          <h3 id={`${uid}-title`} className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {title}
          </h3>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            {value.master ? description : pausedText}
          </p>
        </div>
        <SoftSwitch
          checked={value.master}
          onCheckedChange={(master) => update({ master })}
          aria-label="Enable all notifications"
        />
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">Activity</span>
        <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
          {value.master ? `${activeCount} of ${initialSettings.length} on` : "Paused"}
        </span>
      </div>

      <motion.ul
        animate={{ opacity: value.master ? 1 : 0.45 }}
        transition={{ duration: 0.25 }}
        className="mt-1.5 divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200/80 dark:divide-zinc-800 dark:border-zinc-800"
        aria-disabled={!value.master}
      >
        {initialSettings.map((s) => {
          const Icon = s.icon ?? Bell;
          const on = value.settings[s.id];
          const titleId = `${uid}-${s.id}-t`;
          const descId = `${uid}-${s.id}-d`;
          return (
            <li key={s.id}>
              <label
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 transition-colors",
                  value.master ? "cursor-pointer hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40" : "cursor-not-allowed",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-[filter] duration-300",
                    s.tint ?? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
                    (!on || !value.master) && "grayscale",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span id={titleId} className="block text-sm font-medium text-zinc-800 dark:text-zinc-100">
                    {s.title}
                  </span>
                  <span id={descId} className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {s.description}
                  </span>
                </span>
                <SoftSwitch
                  size="sm"
                  checked={on && value.master}
                  disabled={!value.master}
                  aria-labelledby={titleId}
                  aria-describedby={descId}
                  onCheckedChange={(v) => update({ settings: { ...value.settings, [s.id]: v } })}
                />
              </label>
            </li>
          );
        })}
      </motion.ul>

      {showFrequency && <div className="mt-4 flex items-center justify-between gap-3">
        <span id={`${uid}-freq`} className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
          Email frequency
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${uid}-freq`}
          className={cn(
            "relative flex rounded-xl bg-zinc-100 p-0.5 transition-opacity dark:bg-zinc-800",
            !value.master && "pointer-events-none opacity-45",
          )}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            const idx = FREQUENCIES.indexOf(value.frequency);
            const next = FREQUENCIES[(idx + (e.key === "ArrowRight" ? 1 : FREQUENCIES.length - 1)) % FREQUENCIES.length];
            update({ frequency: next });
            const btn = e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next}"]`);
            btn?.focus();
          }}
        >
          {FREQUENCIES.map((f) => {
            const active = value.frequency === f;
            return (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={active}
                data-value={f}
                tabIndex={active ? 0 : -1}
                disabled={!value.master}
                onClick={() => update({ frequency: f })}
                className={cn(
                  "relative z-10 rounded-[10px] px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60",
                  active ? "text-zinc-900 dark:text-zinc-50" : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200",
                )}
              >
                {active && (
                  <motion.span
                    layoutId={`${uid}-freq-pill`}
                    transition={{ type: "spring", stiffness: 500, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-[10px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_2px_6px_-2px_rgba(0,0,0,0.08)] dark:bg-zinc-950 dark:shadow-black/40"
                  />
                )}
                {f}
              </button>
            );
          })}
        </div>
      </div>}

      <AnimatePresence initial={false}>
        {(dirty || saveState !== "idle") && (
          <motion.div
            key="bar"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="overflow-hidden"
          >
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-zinc-50 p-1.5 pl-3 dark:bg-zinc-800/50">
              <span className="text-xs text-zinc-500 dark:text-zinc-400" aria-live="polite">
                {error
                  ? error
                  : saveState === "saved"
                  ? "Preferences saved"
                  : `${changedCount} unsaved ${changedCount === 1 ? "change" : "changes"}`}
              </span>
              <div className="flex items-center gap-1.5">
                {saveState === "idle" && (
                  <button
                    type="button"
                    onClick={() => setValue(saved)}
                    className="h-8 rounded-lg px-3 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 dark:text-zinc-300 dark:hover:bg-zinc-700/60"
                  >
                    Discard
                  </button>
                )}
                <motion.button
                  type="button"
                  layout
                  onClick={() => void save()}
                  disabled={saveState !== "idle"}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-50 dark:focus-visible:ring-offset-zinc-900",
                    saveState === "saved"
                      ? "bg-emerald-500 text-white focus-visible:ring-emerald-400"
                      : "bg-zinc-900 text-white hover:bg-zinc-800 focus-visible:ring-zinc-400 disabled:opacity-90 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200",
                  )}
                >
                  {saveState === "saving" && <MessageLoading />}
                  {saveState === "saved" && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : "Save changes"}
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SettingsSwitches;
