import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = 'http://localhost:5180'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets a page tell whether the running server started before the page was built.
  define: { __BUILT__: Date.now() },
  // The Host header is left as the browser sent it, so the backend's same-origin check still holds.
  server: { port: 5173, proxy: { '/api': backend, '/hubs': { target: backend, ws: true } } },
  build: { outDir: '../src/VeyraLabs.Api/wwwroot', license: { fileName: 'third-party-licenses.md' }, emptyOutDir: true, chunkSizeWarningLimit: 900 },
})
