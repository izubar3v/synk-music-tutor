import { defineConfig } from 'vitest/config'
import { localStems } from './scripts/stemServer.ts'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react(), localStems],
  server: { watch: { ignored: ['**/.synk-env/**', '**/.synk-models/**', '**/.synk-cache/**'] } },
  test: { include: ['tests/*.test.ts'] },
})
