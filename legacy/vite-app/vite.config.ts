import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Which build an error came from (Netlify sets COMMIT_REF), shown in the admin portal's Errors tab
  define: { __APP_RELEASE__: JSON.stringify(process.env.COMMIT_REF?.slice(0, 7) ?? 'dev') },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})
