/**
 * Reads a receipt or bill on the phone itself and pulls out what an expense needs: the
 * shop or company and the total. Nothing is sent anywhere.
 *
 * Photos go through Tesseract (German model, served from /ocr, see scripts/copy-ocr.mjs).
 * PDFs are read with pdf.js: most bills have real text in them; a scanned PDF without text
 * has its first page drawn and read like a photo. Both are only downloaded the first time
 * someone scans something.
 */

export type ReceiptGuess = {
  /** Shop or company, like "REWE" or "Stadtwerke Pinneberg" */
  title?: string
  /** Total in cents */
  amount?: number
}

// ── Reading the text ────────────────────────────────────────────────────

type TesseractWorker = { recognize(image: Blob | HTMLCanvasElement): Promise<{ data: { text: string } }> }
let worker: Promise<TesseractWorker> | null = null

function ocrWorker() {
  worker ??= import('tesseract.js').then(({ createWorker }) =>
    createWorker('deu', 1, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr',
      // The worker file comes from Rota's own site, not a blob: link (blocked by the security headers)
      workerBlobURL: false,
    }) as Promise<TesseractWorker>,
  ).catch((e) => {
    worker = null
    throw e
  })
  return worker
}

async function textOfImage(image: Blob | HTMLCanvasElement) {
  const w = await ocrWorker()
  const { data } = await w.recognize(image)
  return data.text
}

async function textOfPdf(file: Blob) {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  try {
    let text = ''
    for (let i = 1; i <= Math.min(doc.numPages, 3); i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      // Put text that sits on the same line back on one line
      let lastY: number | null = null
      for (const item of content.items as Array<{ str: string; transform: number[]; hasEOL?: boolean }>) {
        const y = item.transform?.[5]
        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) text += '\n'
        else if (text && !text.endsWith('\n')) text += ' '
        text += item.str
        if (y !== undefined) lastY = y
      }
      text += '\n'
    }
    if (text.replace(/\s/g, '').length > 20) return text
    // A scan without a text layer: read the first page as a picture
    const page = await doc.getPage(1)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
    return textOfImage(canvas)
  } finally {
    void doc.destroy()
  }
}

/** Read a receipt photo or a PDF bill. Throws when it can't be read at all. */
export async function readReceipt(file: Blob): Promise<ReceiptGuess> {
  const text = file.type === 'application/pdf' ? await textOfPdf(file) : await textOfImage(file)
  return parseReceipt(text)
}

// ── Making sense of it ──────────────────────────────────────────────────

/** "23,45", "1.234,56", "23.45", "1,234.56" → cents. The last separator with two digits after it is the decimal one. */
function cents(raw: string): number | undefined {
  const s = raw.replace(/\s/g, '')
  const m = s.match(/^(\d{1,3}(?:[.,']\d{3})*|\d+)[.,](\d{2})$/)
  if (!m) return undefined
  const n = Math.round(Number(`${m[1].replace(/[.,']/g, '')}.${m[2]}`) * 100)
  return n > 0 && n < 10_000_000 ? n : undefined
}

const AMOUNT = /(?:€\s*)?-?(\d{1,3}(?:[.,']\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?:\s*(?:€|EUR|eur))?(?![\d%])/g

const amountsIn = (line: string) => [...line.matchAll(AMOUNT)].map((m) => cents(m[1])).filter((n): n is number => n !== undefined)

// Words that sit next to the total on German (and English) receipts and bills
const TOTAL_WORDS = [
  /zu\s*zahlen/i,
  /zahlbetrag|zahlbarer\s+betrag/i,
  /rechnungsbetrag|endbetrag|gesamtbetrag|bruttobetrag|gesamtsumme/i,
  /\bsumme\b|\bsumme\s*eur/i,
  /\bgesamt\b/i,
  /\btotal\b|amount\s+due|grand\s+total/i,
  /\bbetrag\b/i,
]
// Lines that have amounts but are never the total
const NOT_TOTAL = /mwst|ust|steuer|netto|zwischensumme|subtotal|rabatt|r[üu]ckgeld|gegeben|pfand|tax|vat|nr\.|ust-?id|iban|bic/i
// Paid by card or cash: the amount on that line is the total too
const PAID = /\b(bar|ec[\s-]?cash|ec[\s-]?karte|girocard|kartenzahlung|visa|mastercard|maestro|kreditkarte|gegeben)\b/i

const KNOWN = [
  'REWE', 'ALDI', 'LIDL', 'EDEKA', 'NETTO', 'PENNY', 'KAUFLAND', 'REAL', 'ROSSMANN', 'BUDNI', 'BUDNIKOWSKY', 'MÜLLER', 'IKEA',
  'OBI', 'HORNBACH', 'BAUHAUS', 'TOOM', 'SATURN', 'MEDIAMARKT', 'MEDIA MARKT', 'TEDI', 'ACTION', 'DEICHMANN', 'NORMA',
  'NAHKAUF', 'TEGUT', 'FAMILA', 'GLOBUS', 'MARKTKAUF', 'ALNATURA', 'DENNS', 'BIO COMPANY', 'APOTHEKE', 'SHELL', 'ARAL',
  'ESSO', 'VODAFONE', 'TELEKOM', 'O2', '1&1', 'STADTWERKE', 'VATTENFALL', 'E.ON', 'EON', 'GEZ', 'RUNDFUNK',
]

function merchant(lines: string[]): string | undefined {
  const upper = lines.slice(0, 15).map((l) => l.toUpperCase())
  // dm writes itself in small letters
  if (upper.some((l) => /\bDM[\s-]*(DROGERIE|MARKT)\b/.test(l))) return 'dm'
  for (const k of KNOWN) {
    const hit = upper.find((l) => new RegExp(`(^|[^A-ZÄÖÜ])${k.replace(/[.&]/g, (c) => `\\${c}`)}([^A-ZÄÖÜ]|$)`).test(l))
    if (!hit) continue
    if (k === 'GEZ' || k === 'RUNDFUNK') return 'Rundfunkbeitrag'
    if (k === 'MEDIAMARKT' || k === 'MEDIA MARKT') return 'MediaMarkt'
    // Short brand names stay as the shop writes them (REWE, ALDI); longer ones keep the rest of the line (Stadtwerke Pinneberg)
    return k.length <= 4 || hit.length >= 40 ? (k.length <= 4 ? k : tidy(k)) : tidy(hit)
  }
  // Otherwise the first line near the top that looks like a name, not an address or a number
  for (const l of lines.slice(0, 8)) {
    const letters = l.replace(/[^A-Za-zÄÖÜäöüß]/g, '')
    if (letters.length < 3 || letters.length < l.replace(/\s/g, '').length * 0.6) continue
    if (/str(\.|aße|asse)|\d{5}|tel|fax|www|@|gmbh\s*&|kasse|beleg|bon\b|rechnung\b/i.test(l)) continue
    return tidy(l)
  }
  return undefined
}

/** "REWE MARKT GMBH" → "Rewe Markt" */
function tidy(s: string) {
  const words = s
    .replace(/[^\p{L}\d&.'\- ]/gu, ' ')
    .replace(/\b(gmbh|ag|kg|ohg|e\.?\s?k\.?|co\.?|mbh|filiale)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const nice = words
    .split(' ')
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ')
  return nice.slice(0, 60) || undefined
}

export function parseReceipt(text: string): ReceiptGuess {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  // 1. A total word, best first, with an amount on the same line (or the next line)
  let amount: number | undefined
  for (const word of TOTAL_WORDS) {
    for (let i = lines.length - 1; i >= 0 && amount === undefined; i--) {
      const l = lines[i]
      if (!word.test(l) || NOT_TOTAL.test(l)) continue
      const here = amountsIn(l)
      const next = here.length ? here : amountsIn(lines[i + 1] ?? '')
      if (next.length) amount = Math.max(...next)
    }
    if (amount !== undefined) break
  }
  // 2. The amount paid by card or cash
  if (amount === undefined)
    for (const l of lines) if (PAID.test(l) && !NOT_TOTAL.test(l)) amount ??= amountsIn(l).sort((a, b) => b - a)[0]
  // 3. The biggest amount on the page that isn't a tax line
  if (amount === undefined) {
    const all = lines.filter((l) => !NOT_TOTAL.test(l)).flatMap(amountsIn)
    if (all.length) amount = Math.max(...all)
  }

  return { title: merchant(lines), amount }
}
