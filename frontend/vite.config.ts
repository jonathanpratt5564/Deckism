import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

function computeAppVersion() {
  try {
    const count = Number(
      execSync('git rev-list --count --after="2026-12-08T23:59:59" HEAD', {
        encoding: 'utf8',
      }).trim(),
    )
    if (Number.isFinite(count) && count >= 0) {
      return `v0.1.0${String(count).padStart(4, '0')}`
    }
  } catch {
    // Fall back when .git metadata is unavailable.
  }
  return 'v0.1.00000'
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(computeAppVersion()),
  },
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
