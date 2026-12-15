import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const COMMIT_COUNT_CUTOFF = '2026-12-08T23:59:59-05:00'

function readStoredCommitCount() {
  try {
    const versionFile = fileURLToPath(new URL('./version.json', import.meta.url))
    const parsed = JSON.parse(readFileSync(versionFile, 'utf8'))
    if (Number.isInteger(parsed?.commitsAfterDec8) && parsed.commitsAfterDec8 >= 0) {
      return parsed.commitsAfterDec8
    }
  } catch {
    // Fall back to git count if version.json is missing or invalid.
  }
  return 0
}

function computeAppVersion() {
  let count = readStoredCommitCount()
  try {
    const parsed = Number(
      execSync(`git rev-list --count --after="${COMMIT_COUNT_CUTOFF}" HEAD`, {
        encoding: 'utf8',
      }).trim(),
    )
    if (Number.isInteger(parsed) && parsed > count) count = parsed
  } catch {
    // Fall back to frontend/version.json when .git metadata is unavailable.
  }
  return `v0.1.0${String(count).padStart(4, '0')}`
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
