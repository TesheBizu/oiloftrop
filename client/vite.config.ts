import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // The API runs next to the site, so /api addresses go to it
  server: {
    proxy: { '/api': 'http://localhost:5000' },
  },
  // Loaded only by the 3D skills view. Without this, the dev server finds it on
  // the first click and reloads the page.
  optimizeDeps: {
    include: ['three', 'three/examples/jsm/environments/RoomEnvironment.js'],
  },
})

