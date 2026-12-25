"use client"

import * as React from "react"
import "./murmuration-wordmark.css"

export interface MurmurationPalette {
  skyTop: string
  skyLow: string
  sun: string
  ink: string
}

export type MurmurationPreset = "dusk" | "dawn" | "paper" | "night" | "transparent"

export interface MurmurationWordmarkProps {
  /** The word the flock forms. */
  word?: string
  /** How many starlings. Scaled down on small screens. Defaults to 4200. */
  birds?: number
  /** Sky and ink preset. */
  preset?: MurmurationPreset
  /** Colour overrides, merged over the preset. */
  palette?: { skyTop?: string; skyLow?: string; sun?: string; ink?: string }
  /** Seconds the flock flies free before its first formation. */
  flyFor?: number
  /** Seconds each formation holds once formed. */
  holdFor?: number
  /** Called once the first formation reaches its hold phase. */
  onFormationComplete?: () => void
  /** Show the reed line along the bottom. */
  reeds?: boolean
  /** The pointer is a hawk the flock flees. */
  interactive?: boolean
  /** Face the word is sampled from. Heavy weights form cleaner letters. */
  fontFamily?: string
  /** Content laid over the sky. */
  children?: React.ReactNode
  /** Root height. A definite length, never a percentage. */
  height?: string
  className?: string
}

const PRESETS: { [K in MurmurationPreset]: MurmurationPalette } = {
  dusk: { skyTop: "#1d2b44", skyLow: "#e89a6a", sun: "#ffd2a0", ink: "#14100f" },
  dawn: { skyTop: "#9fb4c9", skyLow: "#f3d6c2", sun: "#fff3df", ink: "#1f2329" },
  paper: { skyTop: "#efe9dd", skyLow: "#e6ddcc", sun: "#ffffff", ink: "#1a1714" },
  night: { skyTop: "#05070d", skyLow: "#1a2236", sun: "#4a5d86", ink: "#dfe6f5" },
  transparent: {
    skyTop: "transparent",
    skyLow: "transparent",
    sun: "transparent",
    ink: "#ffffff",
  },
}

const SANS_STACK = '"Inter Tight", "Inter", "Helvetica Neue", Arial, system-ui, sans-serif'
const FORMATION_SECONDS = 2.4
const SCATTER_SECONDS = 0.6

interface FormationTarget {
  x: Float32Array
  y: Float32Array
  birdPoint: Int32Array
}

/** Small seeded PRNG (mulberry32). */
export function mmwRandom(seed: number) {
  let a = (seed >>> 0) || 1
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Divergence-free curl current in unit space. */
export function mmwCurl(x: number, y: number, t: number) {
  const a = 1.7 * x + t
  const b = 1.3 * y - 0.6 * t
  const c = 2.9 * y + 1.1 * x - 0.8 * t
  const d = 4.3 * x - 3.7 * y + 1.3 * t
  const dpdx =
    1.7 * Math.cos(a) * Math.cos(b) +
    0.6 * 1.1 * Math.cos(c) -
    0.35 * 4.3 * Math.sin(d)
  const dpdy =
    -1.3 * Math.sin(a) * Math.sin(b) +
    0.6 * 2.9 * Math.cos(c) +
    0.35 * 3.7 * Math.sin(d)
  return [dpdy, -dpdx]
}

/** The flock's wandering centre in unit space. */
export function mmwCentre(t: number) {
  return [
    0.42 * Math.sin(t * 0.21) + 0.12 * Math.sin(t * 0.53 + 1),
    0.16 * Math.sin(t * 0.33 + 2) - 0.08,
  ]
}

/** Smoothstep. */
export function mmwEase(k: number) {
  const x = k < 0 ? 0 : k > 1 ? 1 : k
  return x * x * (3 - 2 * x)
}

/** Pair every bird with a shuffled target point. */
export function mmwAssign(birds: number, points: number, seed: number) {
  const out = new Int32Array(birds)
  if (points <= 0) return out.fill(-1)
  const order = new Int32Array(points)
  for (let i = 0; i < points; i++) order[i] = i
  const rand = mmwRandom(seed)
  for (let i = points - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = order[i]
    order[i] = order[j]
    order[j] = tmp
  }
  for (let i = 0; i < birds; i++) out[i] = order[i % points]
  return out
}

/** A colour at an alpha, for #rgb / #rrggbb; anything else is returned as-is. */
export function mmwAlpha(hex: string, alpha: number) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || "").trim())
  if (!m) return hex
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1]
  return (
    "rgba(" +
    parseInt(h.slice(0, 2), 16) +
    "," +
    parseInt(h.slice(2, 4), 16) +
    "," +
    parseInt(h.slice(4, 6), 16) +
    "," +
    alpha +
    ")"
  )
}

function getFormationPoints(
  word: string,
  width: number,
  height: number,
  fontFamily: string,
  random: () => number,
) {
  const mask = document.createElement("canvas")
  mask.width = width
  mask.height = height
  const ctx = mask.getContext("2d", { willReadFrequently: true })
  const points: number[] = []
  if (!ctx) return points

  ctx.font = "900 100px " + fontFamily
  const wordWidth = ctx.measureText(word || " ").width || 1
  const size = Math.min(((width * 0.74) / wordWidth) * 100, (height * 0.4) / 0.72)
  ctx.font = "900 " + size + "px " + fontFamily
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = "#fff"
  ctx.fillText(word || " ", width / 2, height * 0.44)

  const image = ctx.getImageData(0, 0, width, height).data
  const step = Math.max(2, Math.round(Math.sqrt((width * height) / 90000)))
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (image[(y * width + x) * 4 + 3] > 128) {
        points.push(x + (random() - 0.5) * step, y + (random() - 0.5) * step)
      }
    }
  }
  return points
}

export default function MurmurationWordmark({
  word = "flock",
  birds = 4200,
  preset = "dusk",
  palette,
  flyFor = 7,
  holdFor = 3.2,
  onFormationComplete,
  reeds = true,
  interactive = true,
  fontFamily = SANS_STACK,
  children,
  height = "100svh",
  className = "",
}: MurmurationWordmarkProps) {
  const colors = { ...(PRESETS[preset] || PRESETS.dusk), ...(palette || {}) }
  const formations = [word]
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const opts = React.useRef({ flyFor, holdFor, interactive, onFormationComplete })
  opts.current = { flyFor, holdFor, interactive, onFormationComplete }
  const key = [
    word,
    birds,
    colors.skyTop,
    colors.skyLow,
    colors.sun,
    colors.ink,
    reeds,
    fontFamily,
  ].join("|")

  React.useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas || !word.trim()) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    let w = 1
    let h = 1
    let dpr = 1
    let n = 0
    let raf = 0
    let visible = true
    let sky: HTMLCanvasElement | null = null
    let px = new Float32Array(0)
    let py = new Float32Array(0)
    let vx = new Float32Array(0)
    let vy = new Float32Array(0)
    let depth = new Float32Array(0)
    let phase = new Float32Array(0)
    let targets: FormationTarget[] = []
    let activeFormation = -1
    let formationNotified = false
    let hx = -1e5
    let hy = -1e5
    let last = performance.now()
    let clock = 0
    const rand = mmwRandom(11)

    const layout = () => {
      const rect = root.getBoundingClientRect()
      w = Math.max(1, Math.round(rect.width))
      h = Math.max(1, Math.round(rect.height))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)

      sky = document.createElement("canvas")
      sky.width = canvas.width
      sky.height = canvas.height
      const skyContext = sky.getContext("2d")
      if (skyContext) {
        skyContext.setTransform(dpr, 0, 0, dpr, 0, 0)
        const gradient = skyContext.createLinearGradient(0, 0, 0, h)
        gradient.addColorStop(0, colors.skyTop)
        gradient.addColorStop(0.78, colors.skyLow)
        gradient.addColorStop(1, colors.skyLow)
        skyContext.fillStyle = gradient
        skyContext.fillRect(0, 0, w, h)

        const sun = skyContext.createRadialGradient(
          w * 0.62,
          h * 0.86,
          0,
          w * 0.62,
          h * 0.86,
          Math.max(w, h) * 0.55,
        )
        sun.addColorStop(0, colors.sun)
        sun.addColorStop(0.25, mmwAlpha(colors.sun, 0.5))
        sun.addColorStop(1, mmwAlpha(colors.sun, 0))
        skyContext.globalAlpha = 0.55
        skyContext.fillStyle = sun
        skyContext.fillRect(0, 0, w, h)
        skyContext.globalAlpha = 1

        const grain = mmwRandom(5)
        for (let i = 0; i < (w * h) / 10; i++) {
          skyContext.fillStyle =
            grain() < 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.035)"
          skyContext.fillRect(grain() * w, grain() * h, 1, 1)
        }

        if (reeds) {
          skyContext.strokeStyle = colors.ink
          skyContext.fillStyle = colors.ink
          const base = h - Math.max(6, h * 0.012)
          skyContext.fillRect(0, base, w, h - base)
          for (let x = -10; x < w + 10; x += 2 + grain() * 9) {
            if (grain() < 0.18) x += grain() * 30
            const tall = Math.pow(grain(), 1.6) * Math.max(34, h * 0.13) + 6
            const lean = (grain() - 0.3) * 10
            skyContext.lineWidth = 0.6 + grain() * 1.2
            skyContext.beginPath()
            skyContext.moveTo(x, base + 2)
            skyContext.quadraticCurveTo(x + lean * 0.3, base - tall * 0.6, x + lean, base - tall)
            skyContext.stroke()
            if (grain() < 0.07) {
              skyContext.beginPath()
              skyContext.ellipse(x + lean, base - tall - 4, 1.8, 6, lean * 0.04, 0, Math.PI * 2)
              skyContext.fill()
            }
          }
        }
      }

      const wantedBirds = Math.round(
        Math.max(600, Math.min(9000, birds)) * Math.min(1, (w * h) / (1440 * 860)),
      )
      if (wantedBirds !== n) {
        n = Math.max(500, wantedBirds)
        px = new Float32Array(n)
        py = new Float32Array(n)
        vx = new Float32Array(n)
        vy = new Float32Array(n)
        depth = new Float32Array(n)
        phase = new Float32Array(n)
        for (let i = 0; i < n; i++) {
          const angle = rand() * Math.PI * 2
          const radius = Math.sqrt(rand())
          px[i] = w * 0.5 + Math.cos(angle) * radius * w * 0.22
          py[i] = h * 0.4 + Math.sin(angle) * radius * h * 0.16
          depth[i] = 0.55 + rand() * 0.45
          phase[i] = rand() * Math.PI * 2
        }
      }

      targets = formations.map((formation, index) => {
        const points = getFormationPoints(formation, w, h, fontFamily, rand)
        return {
          x: new Float32Array(points.filter((_, i) => i % 2 === 0)),
          y: new Float32Array(points.filter((_, i) => i % 2 === 1)),
          birdPoint: mmwAssign(n, points.length / 2, 23 + index),
        }
      })
      activeFormation = -1
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!visible) {
        last = now
        return
      }

      const dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000)
      last = now
      clock += dt
      const options = opts.current
      const fly = Math.max(1, options.flyFor)
      const hold = Math.max(0.5, options.holdFor)
      const formationCycle = FORMATION_SECONDS + hold + SCATTER_SECONDS
      const cycle = fly + formationCycle * formations.length
      const cycleTime = clock % Math.max(1, cycle)
      let formationIndex = -1
      let pull = 0
      let formationCompleteThisFrame = false

      if (reduced) {
        formationIndex = 0
        pull = 1
        formationCompleteThisFrame = true
      } else if (cycleTime >= fly) {
        const formationTime = cycleTime - fly
        formationIndex = Math.min(
          formations.length - 1,
          Math.floor(formationTime / formationCycle),
        )
        const phaseTime = formationTime % formationCycle
        if (phaseTime <= FORMATION_SECONDS) {
          pull = mmwEase(phaseTime / FORMATION_SECONDS)
        } else if (phaseTime <= FORMATION_SECONDS + hold) {
          pull = 1
        } else {
          pull =
            1 -
            mmwEase(
              (phaseTime - FORMATION_SECONDS - hold) / SCATTER_SECONDS,
            )
        }
        formationCompleteThisFrame = phaseTime >= FORMATION_SECONDS
      }

      if (formationIndex >= 0 && formationIndex !== activeFormation) {
        activeFormation = formationIndex
      }
      const currentTargets = formationIndex >= 0 ? targets[formationIndex] : null
      const u = Math.min(w, h)
      const centre = mmwCentre(clock)
      const centreX = w / 2 + centre[0] * w * 0.5
      const centreY = h * 0.42 + centre[1] * h
      const time = clock * 0.35
      const hawk = options.interactive && hx > -1e4
      const hawkRadius = u * 0.16

      for (let i = 0; i < n; i++) {
        const x = px[i]
        const y = py[i]
        let ax = 0
        let ay = 0
        const fx = (x - w / 2) / u
        const fy = (y - h / 2) / u
        const curl = mmwCurl(fx * 2.2 + depth[i] * 0.25, fy * 2.2, time)
        const free = 1 - pull
        ax += curl[0] * 420 * free
        ay += curl[1] * 420 * free

        const dxCentre = centreX - x
        const dyCentre = (centreY - y) * 1.6
        const distanceCentre = Math.hypot(dxCentre, dyCentre) / u
        const hold = distanceCentre < 0.14 ? 0.15 : 0.15 + (distanceCentre - 0.14) * 6
        ax += dxCentre * hold * 2.2 * free
        ay += dyCentre * hold * 1.6 * free

        const pointIndex = currentTargets?.birdPoint[i] ?? -1
        if (pull > 0 && pointIndex >= 0 && currentTargets) {
          ax += (currentTargets.x[pointIndex] - x) * 9 * pull - vx[i] * 3.2 * pull
          ay += (currentTargets.y[pointIndex] - y) * 9 * pull - vy[i] * 3.2 * pull
        }

        if (hawk) {
          const dx = x - hx
          const dy = y - hy
          const distanceSquared = dx * dx + dy * dy
          if (distanceSquared < hawkRadius * hawkRadius) {
            const distance = Math.sqrt(distanceSquared) + 0.01
            const force = (1 - distance / hawkRadius) * 5200
            ax += (dx / distance) * force
            ay += (dy / distance) * force
          }
        }

        if (reduced && pull > 0 && pointIndex >= 0 && currentTargets) {
          px[i] = currentTargets.x[pointIndex]
          py[i] = currentTargets.y[pointIndex]
          vx[i] = 0
          vy[i] = 0
          continue
        }

        let nextVx = (vx[i] + ax * dt) * (1 - 1.1 * dt)
        let nextVy = (vy[i] + ay * dt) * (1 - 1.1 * dt)
        const speed = Math.hypot(nextVx, nextVy)
        const speedLimit = 520 + 380 * pull
        if (speed > speedLimit) {
          nextVx = (nextVx / speed) * speedLimit
          nextVy = (nextVy / speed) * speedLimit
        }
        vx[i] = nextVx
        vy[i] = nextVy
        px[i] = x + nextVx * dt
        py[i] = y + nextVy * dt
        phase[i] += dt * (9 + speed * 0.02)
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (sky) ctx.drawImage(sky, 0, 0)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath()
        for (let i = 0; i < n; i++) {
          const near = depth[i] > 0.78
          if ((pass === 1) !== near) continue
          const size = (1.6 + depth[i] * 2.2) * (1 - 0.35 * pull)
          const speed = Math.hypot(vx[i], vy[i]) + 0.001
          const dx = vx[i] / speed
          const dy = vy[i] / speed
          const flap = 0.55 + 0.45 * Math.sin(phase[i])
          const bx = px[i]
          const by = py[i]
          const wingX = -dx * size
          const wingY = -dy * size
          const normalX = -dy * size * flap
          const normalY = dx * size * flap
          ctx.moveTo(bx + wingX + normalX, by + wingY + normalY)
          ctx.lineTo(bx, by)
          ctx.lineTo(bx + wingX - normalX, by + wingY - normalY)
        }
        ctx.strokeStyle = colors.ink
        ctx.globalAlpha = pass === 0 ? 0.55 : 0.92
        ctx.lineWidth = pass === 0 ? 0.9 : 1.25
        ctx.stroke()
      }
      ctx.globalAlpha = 1

      if (formationCompleteThisFrame && !formationNotified) {
        formationNotified = true
        options.onFormationComplete?.()
      }
    }

    const onMove = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      hx = event.clientX - bounds.left
      hy = event.clientY - bounds.top
    }
    const onLeave = () => {
      hx = -1e5
      hy = -1e5
    }
    const resizeObserver = new ResizeObserver(layout)
    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries[0] ? entries[0].isIntersecting : true
    })
    let alive = true

    layout()
    raf = requestAnimationFrame(frame)
    root.addEventListener("pointermove", onMove)
    root.addEventListener("pointerleave", onLeave)
    resizeObserver.observe(root)
    intersectionObserver.observe(root)
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive) layout()
      })
    }
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      root.removeEventListener("pointermove", onMove)
      root.removeEventListener("pointerleave", onLeave)
    }
  }, [key])

  const style = {
    height,
    "--mmw-sky": colors.skyTop,
  } as React.CSSProperties

  return (
    <div ref={rootRef} className={"mmw-root " + className} style={style}>
      <canvas ref={canvasRef} aria-hidden="true" />
      <span className="mmw-sr">{word}</span>
      {children ? <div className="mmw-over">{children}</div> : null}
    </div>
  )
}
