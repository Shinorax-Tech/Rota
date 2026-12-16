import { cn } from '@/lib/utils'
import { WORDMARK } from './wordmark-path'

/**
 * The Rota icon: layered cards with a tick on amber arcs.
 * "app" is the rounded-square app icon; "round" is the same icon cut to a circle,
 * for pills and other fully rounded spots so the curves match.
 */
export function Logo({ className, shape = 'app' }: { className?: string; shape?: 'app' | 'round' }) {
  return shape === 'round' ? (
    <img src="/brand/rota-round.webp" alt="" className={cn('size-10 rounded-full', className)} />
  ) : (
    <img src="/brand/rota-icon.webp" alt="" className={cn('size-10', className)} />
  )
}

/** Handwritten "Rota" wordmark with a yellow swoosh */
export function Wordmark({ className, color = 'currentColor' }: { className?: string; color?: string }) {
  return (
    <svg viewBox={`0 0 ${WORDMARK.w} ${WORDMARK.h}`} className={cn('h-8 w-auto', className)} role="img" aria-label="Rota">
      <path d={WORDMARK.d} fill={color} />
      <path d={WORDMARK.swoosh} fill="none" stroke="#FFC94D" strokeWidth={7} strokeLinecap="round" />
    </svg>
  )
}
