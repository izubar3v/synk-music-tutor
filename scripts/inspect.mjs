import { analyzeSong } from '../src/tempo.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
mkdirSync('.synk-cache', { recursive: true })
for (let i = 0; i < 4; i++) {
  const path = 'public/local-audio/' + i
  for (const file of [path + '.mp3', path + '-0.ogg']) {
    if (!existsSync(file)) continue
    const pcm = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
      { maxBuffer: 50e6 },
    )
    const audio = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4)
    const { wave, ...result } = analyzeSong(audio, 16000)
    console.log(file, audio.length / 16000, result)

    if (file.endsWith('mp3')) writeFileSync('.synk-cache/' + i + '.json', JSON.stringify({ wave, ...result }))
  }
}
