import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // Loaded only by the 3D skills view. Without this, the dev server finds it on
  // the first click and reloads the page.
  optimizeDeps: {
    include: ['three', 'three/examples/jsm/environments/RoomEnvironment.js'],
  },
})

