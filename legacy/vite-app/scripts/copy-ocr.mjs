// Copies the on-device receipt reader (Tesseract, German language data) into public/ocr,
// so it is served from Rota's own site: no outside servers, and the strict security
// headers in netlify.toml still hold. Runs before `npm run dev` and `npm run build`.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'ocr')
mkdirSync(out, { recursive: true })
const nm = (p) => join(root, 'node_modules', p)
const files = [
  [nm('tesseract.js/dist/worker.min.js'), 'worker.min.js'],
  // Only the LSTM engine is used; the worker picks the fastest one the phone supports
  [nm('tesseract.js-core/tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  [nm('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
  [nm('tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'), 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  // German receipts and bills (the small "best_int" model, about 1.3 MB)
  [nm('@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz'), 'deu.traineddata.gz'],
]
for (const [from, name] of files) copyFileSync(from, join(out, name))
console.log(`Receipt reader copied to public/ocr (${files.length} files)`)
