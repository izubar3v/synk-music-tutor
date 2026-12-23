import { defineConfig } from 'vitest/config'
import { readFileSync } from 'node:fs'
import { localStems } from './scripts/stemServer.ts'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  ...(mode === 'pages' && {
    base: '/synk/',
    publicDir: false,
    build: { outDir: 'dist-pages' },
  }),
  plugins: [
    react(),
    localStems,
    mode === 'pages' && {
      name: 'synk-pages',
      generateBundle() {
        // Include only the four bundled recordings and their stems, never other local files.
        const files = ['robot.glb', 'RobotExpressive.md', 'synk.svg']
        for (let i = 0; i < 4; i++) {
          files.push(`local-audio/${i}.mp3`)
          for (let j = 0; j < 4; j++) files.push(`local-audio/${i}-${j}.ogg`)
        }
        for (const fileName of files) {
          this.emitFile({ type: 'asset', fileName, source: readFileSync('public/' + fileName) })
        }
        this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' })
      },
    },
  ],
  server: { watch: { ignored: ['**/.synk-env/**', '**/.synk-models/**', '**/.synk-cache/**'] } },
  test: { include: ['tests/*.test.ts'] },
}))
