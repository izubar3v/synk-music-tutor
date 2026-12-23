import { analyzeSong } from './tempo'
self.onmessage = (ev: MessageEvent<Float32Array>) => {
  try {
    self.postMessage(analyzeSong(ev.data, 44100))
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Не удалось разобрать трек' })
  }
}
