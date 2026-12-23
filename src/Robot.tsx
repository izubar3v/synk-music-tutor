import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { app } from './session'
import { part, type Round } from './round'

// The model and platform share a small transparent surface at the edge of the tunnel.
export default function Robot({ r }: { r: Round }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    } catch {
      return
    }
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 40)
    camera.position.set(-2.2, 3.8, 12.7)
    camera.lookAt(0, 2.1, 0)
    scene.add(new THREE.HemisphereLight(0xfffaff, 0x765adc, 2.1))
    const key = new THREE.DirectionalLight(0xe4eeff, 3.2)
    key.position.set(-3, 6, 5)
    const rim = new THREE.DirectionalLight(0x995aff, 6)
    rim.position.set(1, 2, -3)
    scene.add(key, rim)
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 1.9, 0.25, 48),
      new THREE.MeshStandardMaterial({ color: 0x44317a, metalness: 0.5 }),
    )
    base.position.y = -0.22
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.36, 0.055, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xcaff00 }),
    )
    halo.rotation.x = Math.PI / 2
    halo.position.y = -0.065
    scene.add(base, halo)
    let frame = 0,
      stopped = false,
      last = -1
    let mixer: THREE.AnimationMixer | undefined
    const dispose = (root: THREE.Object3D) =>
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose()
          if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
        }
      })
    const lost = (ev: Event) => {
      ev.preventDefault()
      cancelAnimationFrame(frame)
      canvas.hidden = true
    }
    canvas.addEventListener('webglcontextlost', lost)
    void new GLTFLoader()
      .loadAsync(import.meta.env.BASE_URL + 'robot.glb')
      .then(({ scene: model, animations }) => {
        if (stopped) {
          dispose(model)
          return
        }
        const dance = THREE.AnimationClip.findByName(animations, 'Dance')
        if (!dance) {
          dispose(model)
          return
        }
        scene.add(model)
        mixer = new THREE.AnimationMixer(model)
        mixer.clipAction(dance).play()
        const draw = (ms: number) => {
          frame = requestAnimationFrame(draw)
          const size = Math.min(340, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.6)))
          if (!size || document.hidden) return
          const calm = app.data.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches
          const beat = app.bar * 4,
            drop = part(r).phase === 'drop'
          const phase = calm ? 0.125 : (beat % (drop ? 4 : 8)) / (drop ? 4 : 8)
          if (size === canvas.width && (last === phase || ms - lastMs < 30)) return
          if (size !== canvas.width) renderer.setSize(size, size, false)
          last = phase
          lastMs = ms
          mixer!.setTime(phase * dance.duration)
          model.rotation.y = -0.32 + (calm ? 0 : 0.18 * Math.sin((beat * Math.PI) / 4))
          halo.material.color.setHex(r.feedback?.ok ? 0x90fff0 : 0xcaff00)
          renderer.render(scene, camera)
          canvas.dataset.pose = phase.toFixed(3)
        }
        let lastMs = -100
        draw(0)
      })
      .catch(() => {
        canvas.hidden = true
      })
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lost)
      mixer?.stopAllAction()
      if (mixer) mixer.uncacheRoot(mixer.getRoot())
      dispose(scene)
      renderer.dispose()
    }
  }, [r])
  return <canvas aria-hidden className="robot" ref={ref} />
}
