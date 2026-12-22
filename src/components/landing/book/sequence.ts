/* ──────────────────────────────────────────────────────────────────────────
 * Sequences d'images du livre 3D (rendus Blender → WebP 1024p).
 * Préchargement progressif, dessin sur <canvas> avec fondu interpolé entre
 * deux frames voisines (fluidité 60fps : plus de sauts frame-par-frame),
 * repli sur la frame disponible la plus proche tant que la séquence
 * n'est pas complète.
 * ────────────────────────────────────────────────────────────────────────── */

export type SeqName = 'hero' | 'open'
export type SeqMeta = {
  frames: number
  width: number
  height: number
  /** Dossier sous /book/ (séquences upscalées 1024p). */
  dir?: string
}

/** Valeurs de repli si /book/manifest.json n'est pas encore lisible. */
export const SEQ_FALLBACK: Record<SeqName, SeqMeta> = {
  hero: { frames: 48, width: 1024, height: 1024, dir: 'hero-1024' },
  open: { frames: 44, width: 1024, height: 1024, dir: 'open-1024' },
}

export type Sequence = {
  meta: SeqMeta
  /** Dessine la frame demandée (0 → frames-1). Retourne true si quelque chose a été peint. */
  draw: (frame: number) => boolean
  destroy: () => void
}

const frameUrl = (name: SeqName, meta: SeqMeta, index: number) =>
  `/book/${meta.dir ?? name}/${name}_${String(index + 1).padStart(4, '0')}.webp`

export function createSequence(
  name: SeqName,
  meta: SeqMeta,
  canvas: HTMLCanvasElement,
  onReady?: () => void,
): Sequence {
  const ctx = canvas.getContext('2d')
  canvas.width = meta.width
  canvas.height = meta.height

  const imgs: Array<HTMLImageElement | null> = new Array(meta.frames).fill(null)
  let destroyed = false
  let started = false
  let pending = -1
  let last = -1

  const ready = (i: number) => {
    const im = imgs[i]
    return !!im && im.complete && im.naturalWidth > 0
  }
  const nearest = (frame: number): number => {
    if (ready(frame)) return frame
    for (let d = 1; d < meta.frames; d++) {
      if (frame - d >= 0 && ready(frame - d)) return frame - d
      if (frame + d < meta.frames && ready(frame + d)) return frame + d
    }
    return -1
  }

  /** Dessine `frame` (fractionnaire) : fondu interpolé entre floor/ceil. */
  function paint(frame: number): boolean {
    if (destroyed || !ctx) return false
    const f = Math.max(0, Math.min(meta.frames - 1, frame))
    const lo = Math.floor(f)
    const hi = Math.min(meta.frames - 1, lo + 1)
    const frac = f - lo
    const loR = ready(lo) ? lo : nearest(lo)
    if (loR < 0) return false
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(imgs[loR]!, 0, 0, canvas.width, canvas.height)
    if (frac > 0.02 && hi !== loR && ready(hi)) {
      ctx.save()
      ctx.globalAlpha = frac
      ctx.drawImage(imgs[hi]!, 0, 0, canvas.width, canvas.height)
      ctx.restore()
    }
    last = f
    return true
  }

  function load(index: number) {
    if (imgs[index]) return
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (destroyed) return
      if (!started) {
        started = true
        onReady?.()
      }
      if (pending >= 0) paint(pending)
    }
    img.src = frameUrl(name, meta, index)
    imgs[index] = img
  }

  // Frame 0 d'abord (affichage immédiat), puis le reste par petits lots.
  load(0)
  let next = 1
  const pump = () => {
    if (destroyed || next >= meta.frames) return
    const batch = Math.min(6, meta.frames - next)
    for (let i = 0; i < batch; i++) load(next + i)
    next += batch
    window.setTimeout(pump, 70)
  }
  window.setTimeout(pump, 200)

  return {
    meta,
    draw(frame: number) {
      const f = Math.max(0, Math.min(meta.frames - 1, frame))
      pending = f
      if (Math.abs(f - last) < 0.01) return true
      return paint(f)
    },
    destroy() {
      destroyed = true
    },
  }
}

/** Charge le manifeste des séquences (nombre de frames, dimensions). */
export async function loadSeqMeta(): Promise<Record<SeqName, SeqMeta>> {
  try {
    const res = await fetch('/book/manifest.json', { cache: 'force-cache' })
    if (!res.ok) return SEQ_FALLBACK
    const json = (await res.json()) as Partial<Record<SeqName, SeqMeta>>
    return {
      hero: json.hero && json.hero.frames > 0 ? json.hero : SEQ_FALLBACK.hero,
      open: json.open && json.open.frames > 0 ? json.open : SEQ_FALLBACK.open,
    }
  } catch {
    return SEQ_FALLBACK
  }
}
