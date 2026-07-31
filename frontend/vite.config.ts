/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // The mock build is published to GitHub Pages under a repo subpath
  // (https://<user>.github.io/rxflow/app/), not the domain root. Vite's
  // default base ('/') makes every asset reference absolute from the
  // domain root, which 404s once the site isn't hosted at the root —
  // the JS/CSS bundle resolves to https://<user>.github.io/assets/...
  // instead of .../rxflow/app/assets/.... A relative base ('./') makes
  // asset paths resolve relative to index.html itself, so it works at
  // any subpath depth. The real (non-mock) build keeps the default root
  // base since it's served from a normal top-level deployment.
  base: process.env.VITE_MOCK_MODE === 'true' ? './' : '/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    globals: true,
  },
})
