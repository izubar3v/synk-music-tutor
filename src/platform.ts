export const platform = {
  now: () => Date.now(),
  background(stop: () => void) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop()
    })
    window.addEventListener('pagehide', stop)
  },
  download(data: string) {
    const link = document.createElement('a')
    link.download = 'synk-v1.json'
    link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  },
}
