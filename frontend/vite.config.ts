import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  test: {
    dir: fileURLToPath(new URL('..', import.meta.url)),
    include: ['tests/frontend/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: fileURLToPath(new URL('../tests/frontend/setup.ts', import.meta.url)),
    globals: true,
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom', 'vitest', '@testing-library/dom', '@testing-library/react', '@testing-library/user-event', '@testing-library/jest-dom'],
  },
})
