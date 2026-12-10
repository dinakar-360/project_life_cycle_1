import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the API runs separately on :3000; the proxy keeps everything same-origin.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
