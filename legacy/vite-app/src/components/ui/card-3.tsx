// 21st.dev "Payment Summary Card" (kavikatiyar/card-3), adapted for Rota's money split:
// pastel surface, euro amounts, and avatars that fall back to a coloured initial.
import * as React from 'react'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Avatar {
  src?: string | null
  alt: string
  color?: string
}

export interface PaymentSummaryCardProps {
  title: string
  /** Amount in euros (can be negative) */
  amount: number
  currency?: string
  /** Small line under the amount */
  caption?: React.ReactNode
  subCardTitle: string
  subCardSubtitle: string
  avatars: Avatar[]
  moreCount?: number
  onSubCardClick?: () => void
  className?: string
}

export const PaymentSummaryCard = React.forwardRef<HTMLDivElement, PaymentSummaryCardProps>(
  ({ title, amount, currency = '€', caption, subCardTitle, subCardSubtitle, avatars, moreCount, onSubCardClick, className }, ref) => {
    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if ((event.key === 'Enter' || event.key === ' ') && onSubCardClick) {
        event.preventDefault()
        onSubCardClick()
      }
    }

    return (
      <div ref={ref} className={cn('blob blob-sun w-full rounded-[1.75rem] p-5 text-[#1c1626]', className)}>
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">{title}</span>

        <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">
          {amount < 0 ? '−' : ''}
          {currency}
          {Math.abs(amount).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
        {caption && <p className="mt-1 text-sm opacity-70">{caption}</p>}

        <div
          role="button"
          tabIndex={0}
          onClick={onSubCardClick}
          onKeyDown={handleKeyDown}
          className="group mt-5 cursor-pointer rounded-2xl bg-white/60 p-4 transition-all duration-300 ease-in-out active:scale-[0.99] hover:bg-white/75"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="font-semibold">{subCardTitle}</p>
              <p className="text-sm opacity-70">{subCardSubtitle}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1c1626] text-white transition-transform duration-300 group-hover:scale-110">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </div>

          <div className="mt-4 flex items-center">
            {avatars.map((avatar, index) =>
              avatar.src ? (
                <img
                  key={index}
                  src={avatar.src}
                  alt={avatar.alt}
                  className="h-10 w-10 rounded-full border-2 border-white object-cover"
                  style={{ marginLeft: index > 0 ? '-12px' : 0 }}
                />
              ) : (
                <span
                  key={index}
                  title={avatar.alt}
                  className="grid h-10 w-10 place-items-center rounded-full border-2 border-white text-sm font-semibold text-white"
                  style={{ marginLeft: index > 0 ? '-12px' : 0, background: avatar.color ?? '#a3a3a3' }}
                >
                  {avatar.alt.slice(0, 1).toUpperCase()}
                </span>
              ),
            )}
            {!!moreCount && moreCount > 0 && (
              <div className="ml-[-12px] flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-[#1c1626] text-sm font-semibold text-white">
                +{moreCount}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  },
)

PaymentSummaryCard.displayName = 'PaymentSummaryCard'
