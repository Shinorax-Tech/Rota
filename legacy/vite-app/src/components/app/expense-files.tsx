// Receipts and bills on an expense: pick or photograph one, it uploads, and (when asked)
// the phone reads the shop and the total off it to fill in the expense.
import { useEffect, useRef, useState } from 'react'
import { Check, ExternalLink, FileText, LoaderCircle, Paperclip, RefreshCw, ScanLine, X } from 'lucide-react'
import ImagePreview from '@/components/ui/image-preview'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  type AttachmentState,
} from '@/components/ui/attachment'
import { Button } from '@/components/ui/button'
import { readReceipt, type ReceiptGuess } from '@/lib/ocr'
import { deleteReceipts, fileSize, MAX_FILES, prepareReceipt, RECEIPT_ACCEPT, uploadReceipt, useReceiptUrl } from '@/lib/receipts'
import { useFlat } from '@/lib/store'
import type { ExpenseFile } from '@/lib/types'

const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

/** One stored receipt: tap the picture (or the PDF icon) to look at it */
export function StoredFile({ file, note, onRemove }: { file: ExpenseFile; note?: string; onRemove?: () => void }) {
  const url = useReceiptUrl(file.path)
  return (
    <Attachment state="done">
      {file.kind === 'image' ? (
        <AttachmentMedia className="p-0">
          <ImagePreview src={url} alt={file.name} className="size-11 rounded-xl" />
        </AttachmentMedia>
      ) : (
        <AttachmentMedia>
          <FileText className="size-5" />
        </AttachmentMedia>
      )}
      <AttachmentContent>
        <AttachmentTitle>{file.kind === 'pdf' ? file.name : 'Receipt photo'}</AttachmentTitle>
        <AttachmentDescription>{note ?? `${file.kind === 'pdf' ? 'PDF' : 'Photo'} · ${fileSize(file.size)}`}</AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        {file.kind === 'pdf' && (
          <AttachmentAction aria-label={`Open ${file.name}`} disabled={!url} onClick={() => url && window.open(url, '_blank', 'noopener')}>
            <ExternalLink className="size-4" />
          </AttachmentAction>
        )}
        {onRemove && (
          <AttachmentAction aria-label="Remove" onClick={onRemove}>
            <X className="size-4" />
          </AttachmentAction>
        )}
      </AttachmentActions>
    </Attachment>
  )
}

type Pending = { id: string; name: string; state: AttachmentState; note: string; retry?: () => void }

/**
 * The receipts of an expense being written or looked at. New files upload straight away;
 * with onRead, each one is also read and the result handed back to fill in the form.
 */
export function ReceiptPicker({
  value,
  onChange,
  onRead,
  canRemove = () => true,
}: {
  value: ExpenseFile[]
  onChange: (files: ExpenseFile[]) => void
  /** Called with what was read off a receipt; leave out to only attach */
  onRead?: (guess: ReceiptGuess) => void
  canRemove?: (file: ExpenseFile) => boolean
}) {
  const { apartment, me } = useFlat()
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Pending[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  // The latest list, for uploads that finish after other changes
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })

  const update = (id: string, patch: Partial<Pending>) => setPending((p) => p.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  async function add(file: File) {
    if (!apartment || !me) return
    const id = crypto.randomUUID()
    const name = file.name || 'Receipt'
    const run = async () => {
      update(id, { state: 'uploading', note: 'Uploading…', retry: undefined })
      const prepared = await prepareReceipt(file)
      if (prepared.error) return update(id, { state: 'error', note: prepared.error })
      const stored = await uploadReceipt(apartment.id, prepared.blob, prepared.kind, name, me.id)
      if (typeof stored === 'string') return update(id, { state: 'error', note: stored, retry: () => void run() })
      let note: string | undefined
      if (onRead) {
        update(id, { state: 'processing', note: 'Reading the receipt…' })
        try {
          const guess = await readReceipt(prepared.blob)
          onRead(guess)
          note =
            guess.amount !== undefined
              ? `Found ${[guess.title, euro(guess.amount)].filter(Boolean).join(' · ')}. Check it below.`
              : 'Couldn’t find the total. Type it in below.'
        } catch {
          note = 'Couldn’t read it. Type the amount in below.'
        }
      }
      if (note) setNotes((n) => ({ ...n, [stored.path]: note }))
      setPending((p) => p.filter((x) => x.id !== id))
      onChange([...latest.current, stored])
    }
    setPending((p) => [...p, { id, name, state: 'uploading', note: 'Uploading…' }])
    await run()
  }

  const remove = (file: ExpenseFile) => {
    onChange(value.filter((f) => f.path !== file.path))
    if (file.addedBy === me?.id) void deleteReceipts([file.path])
  }

  const full = value.length + pending.length >= MAX_FILES

  return (
    <div className="flex flex-col gap-2">
      {value.map((f) => (
        <StoredFile key={f.path} file={f} note={notes[f.path]} onRemove={canRemove(f) ? () => remove(f) : undefined} />
      ))}
      {pending.map((p) => (
        <Attachment key={p.id} state={p.state}>
          <AttachmentMedia>
            {p.state === 'error' ? <X className="size-4" /> : p.state === 'done' ? <Check className="size-4" /> : <LoaderCircle className="size-4 animate-spin" />}
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{p.name}</AttachmentTitle>
            <AttachmentDescription>{p.note}</AttachmentDescription>
          </AttachmentContent>
          <AttachmentActions>
            {p.retry && (
              <AttachmentAction aria-label="Try again" onClick={p.retry}>
                <RefreshCw className="size-3.5 text-destructive" />
              </AttachmentAction>
            )}
            {p.state === 'error' && (
              <AttachmentAction aria-label="Remove" onClick={() => setPending((x) => x.filter((y) => y.id !== p.id))}>
                <X className="size-4" />
              </AttachmentAction>
            )}
          </AttachmentActions>
        </Attachment>
      ))}
      <input
        ref={input}
        type="file"
        accept={RECEIPT_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])].slice(0, MAX_FILES - value.length - pending.length)
          e.target.value = ''
          for (const f of files) void add(f)
        }}
      />
      {!full && (
        <Button type="button" variant="outline" className="h-12 w-full justify-start gap-3 rounded-2xl border-dashed" onClick={() => input.current?.click()}>
          {onRead ? <ScanLine className="size-5" /> : <Paperclip className="size-5" />}
          <span className="flex flex-col items-start leading-tight">
            <span>{onRead ? 'Scan a receipt or bill' : 'Attach a receipt or bill'}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {onRead ? 'Photo or PDF. Rota reads the shop and total for you.' : 'Photo or PDF, up to 5 MB'}
            </span>
          </span>
        </Button>
      )}
    </div>
  )
}
