// Encode les rendus Blender du livre (PNG RGBA) en séquences WebP légères
// servies par la landing (canvas scrub) + posters.
//
// Usage : node scripts/book3d/encode-assets.mjs [--only=hero|open]
import { mkdir, readdir, stat, copyFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'

const SRC_ROOT = path.join(os.tmpdir(), 'opencode', 'book3d')
const OUT_ROOT = path.resolve(process.cwd(), 'public', 'book')
const onlyArg = process.argv.find((a) => a.startsWith('--only='))
const only = onlyArg ? onlyArg.split('=')[1] : null

const SEQUENCES = [
  { name: 'hero', width: 840, height: 840, quality: 82 },
  { name: 'open', width: 1000, height: 727, quality: 80 },
]

async function encodeSequence(seq) {
  const srcDir = path.join(SRC_ROOT, seq.name)
  const outDir = path.join(OUT_ROOT, seq.name)
  await mkdir(outDir, { recursive: true })
  let files = []
  try {
    files = (await readdir(srcDir)).filter((f) => /^[a-z]+_\d+\.png$/i.test(f)).sort()
  } catch {
    console.log(`[${seq.name}] source absente : ${srcDir}`)
    return 0
  }
  if (files.length === 0) {
    console.log(`[${seq.name}] aucune frame`)
    return 0
  }
  let total = 0
  for (let i = 0; i < files.length; i++) {
    const out = path.join(outDir, `${seq.name}_${String(i + 1).padStart(4, '0')}.webp`)
    await sharp(path.join(srcDir, files[i]))
      .resize(seq.width, seq.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: seq.quality, alphaQuality: 82, effort: 5 })
      .toFile(out)
    total += (await stat(out)).size
  }
  // Poster : frame finale, transparence conservée (fallback SSR / reduced motion
  // posé sur le fond émeraude de la landing, sans rectangle visible).
  const last = files[files.length - 1]
  const posterName = seq.name === 'hero' ? 'hero-poster.webp' : 'open-poster.webp'
  const flat = await sharp(path.join(srcDir, last))
    .resize(seq.width, seq.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 84, alphaQuality: 88, effort: 5 })
    .toFile(path.join(OUT_ROOT, posterName))
  console.log(
    `[${seq.name}] ${files.length} frames → ${(total / 1024 / 1024).toFixed(2)} Mo ` +
      `(${(total / files.length / 1024).toFixed(0)} Ko/frame), poster ${(flat.size / 1024).toFixed(0)} Ko`,
  )
  return files.length
}

async function main() {
  await mkdir(OUT_ROOT, { recursive: true })
  for (const seq of SEQUENCES) {
    if (only && seq.name !== only) continue
    await encodeSequence(seq)
  }
  // Manifest consommé par la landing (nombre de frames, dimensions).
  const manifestPath = path.join(OUT_ROOT, 'manifest.json')
  let manifest = {}
  try {
    manifest = JSON.parse(await (await import('node:fs/promises')).readFile(manifestPath, 'utf8'))
  } catch {
    manifest = {}
  }
  for (const seq of SEQUENCES) {
    if (only && seq.name !== only) continue
    const dir = path.join(OUT_ROOT, seq.name)
    let n = 0
    try {
      n = (await readdir(dir)).filter((f) => f.endsWith('.webp')).length
    } catch {
      n = 0
    }
    if (n > 0) manifest[seq.name] = { frames: n, width: seq.width, height: seq.height }
  }
  const { writeFile } = await import('node:fs/promises')
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2))
  console.log('manifest', manifest)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
