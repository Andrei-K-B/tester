/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // './' makes asset URLs relative so the build works on GitHub Pages
  // whether it is served from /<repo-name>/ or a custom domain.
  base: './',
  plugins: [react()],
  // Frontend unit tests only; the server has its own (cd server && npm test).
  test: { include: ['src/**/*.test.{ts,tsx}'] },
})
