// 21st.dev "Onboarding Dialog" (patrick-xin/onboarding-dialog), adapted for Rota:
// slides come in as props with a live picture instead of an image, it sits as a sheet at
// the bottom on phones, it is a real modal dialog (focus kept inside, Escape skips), and
// the buttons use Rota's own Button.
import * as React from "react"
import { motion, useReducedMotion } from "motion/react"
import useEmblaCarousel from "embla-carousel-react"
import { createPortal } from "react-dom"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type OnboardingSlide = {
  id: string
  title: string
  description: string
  /** The picture at the top of the slide */
  art: React.ReactNode
}

export function OnboardingDialog({
  slides,
  open,
  onDone,
  doneLabel = "Get started",
}: {
  slides: OnboardingSlide[]
  open: boolean
  /** Called on the last Next, on Skip and on Escape */
  onDone: () => void
  doneLabel?: string
}) {
  const reduceMotion = useReducedMotion()
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false, duration: reduceMotion ? 0 : 25 })
  const [activeIndex, setActiveIndex] = React.useState(0)
  const dialog = React.useRef<HTMLDivElement>(null)
  const titleId = React.useId()

  React.useEffect(() => {
    if (!emblaApi) return
    const onSelect = () => setActiveIndex(emblaApi.selectedScrollSnap())
    onSelect()
    emblaApi.on("select", onSelect)
    return () => {
      emblaApi.off("select", onSelect)
    }
  }, [emblaApi])

  // Modal: focus moves in, stays in, and Escape counts as Skip
  React.useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    dialog.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone()
      if (e.key !== "Tab" || !dialog.current) return
      const f = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled])")]
      if (!f.length) return
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault()
        f[f.length - 1].focus()
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault()
        f[0].focus()
      }
    }
    document.addEventListener("keydown", onKey)
    // The app behind can't be tapped or reached by a screen reader while this is open
    const app = document.getElementById("root")
    app?.setAttribute("inert", "")
    return () => {
      app?.removeAttribute("inert")
      document.removeEventListener("keydown", onKey)
      prev?.focus?.()
    }
  }, [open, onDone])

  if (!open) return null

  const isFirstSlide = activeIndex === 0
  const isLastSlide = activeIndex === slides.length - 1
  const currentSlide = slides[activeIndex] ?? slides[0]

  const handleNext = () => {
    if (isLastSlide) return onDone()
    emblaApi?.scrollNext()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50 animate-in fade-in" aria-hidden />

      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] w-full max-w-md overflow-hidden rounded-[1.75rem] border border-border bg-background shadow-2xl animate-in fade-in slide-in-from-bottom-6 sm:mb-0"
      >
        <div className="p-3">
          {/* Carousel: swipe or use the buttons */}
          <div ref={emblaRef} className="overflow-hidden rounded-[1.25rem]">
            {/* A gap between slides so the edge of the next one never peeks in */}
            <div className="-ml-3 flex">
              {slides.map((slide, i) => (
                <div key={slide.id} className="min-w-0 flex-[0_0_100%] pl-3" aria-hidden={i !== activeIndex}>
                  <div className="overflow-hidden rounded-[1.25rem]">{slide.art}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Dots */}
          <div className="mt-3 flex items-center justify-center gap-2">
            {slides.map((slide, index) => (
              <motion.div
                key={slide.id}
                animate={{ opacity: index === activeIndex ? 1 : 0.5, width: index === activeIndex ? 24 : 16 }}
                initial={false}
                transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
              >
                {/* The tap area is taller than the dot it shows */}
                <button
                  onClick={() => emblaApi?.scrollTo(index)}
                  aria-label={`Step ${index + 1} of ${slides.length}: ${slide.title}`}
                  aria-current={index === activeIndex ? "step" : undefined}
                  className="group flex h-6 w-full cursor-pointer items-center"
                >
                  <span
                    className={cn(
                      "h-2 w-full rounded-full transition-colors",
                      index === activeIndex ? "bg-foreground" : "bg-border group-hover:bg-muted-foreground",
                    )}
                  />
                </button>
              </motion.div>
            ))}
          </div>

          {/* Title + description, cross-fading */}
          <div className="mt-2 grid px-2" aria-live="polite">
            {slides.map((slide) => (
              <motion.div
                key={slide.id}
                animate={{ opacity: currentSlide.id === slide.id ? 1 : 0 }}
                initial={false}
                className="col-start-1 row-start-1"
                style={{ pointerEvents: currentSlide.id === slide.id ? "auto" : "none" }}
                aria-hidden={currentSlide.id !== slide.id}
                transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}
              >
                <h2 id={currentSlide.id === slide.id ? titleId : undefined} className="text-xl font-semibold text-foreground">
                  {slide.title}
                </h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{slide.description}</p>
              </motion.div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-5 flex items-center justify-between gap-2 px-1 pb-1">
            <div>
              {!isFirstSlide && (
                <Button variant="ghost" className="h-11 px-4" onClick={() => emblaApi?.scrollPrev()}>
                  Back
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!isLastSlide && (
                <Button variant="ghost" className="h-11 px-4 text-muted-foreground" onClick={onDone}>
                  Skip
                </Button>
              )}
              <Button data-autofocus className="h-11 min-w-28 px-5" onClick={handleNext}>
                {isLastSlide ? doneLabel : "Next"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
