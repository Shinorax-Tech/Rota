import { cn } from '@/lib/utils'
import { WORDMARK } from './wordmark-path'

/** The app icon: three stacked, tilted layers with a tick */
export function Logo({ className }: { className?: string }) {
  return <img src="/logo.svg" alt="" className={cn('size-10 rounded-[22%]', className)} />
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
