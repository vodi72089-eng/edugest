/* ──────────────────────────────────────────────────────────────────────────
 * GET /api/book/narration?chapter=0..4
 *
 * Sert la narration d'un chapitre du livre :
 *   1. le fichier pré-généré public/book/audio/ch-N.mp3 s'il existe ;
 *   2. sinon la synthèse Gemini TTS (cache mémoire par chapitre).
 * Aucune clé ni détail interne n'est exposé dans la réponse.
 * ────────────────────────────────────────────────────────────────────────── */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NARRATION } from '@/components/landing/book/narration'
import { BookTtsError, synthesizeChapter } from '@/lib/book-tts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const cache = new Map<number, Buffer>()

const STATIC_DIRS = [
  path.join(process.cwd(), 'public', 'book', 'audio'),
  path.join(process.cwd(), '.next', 'standalone', 'public', 'book', 'audio'),
]

async function readStaticChapter(chapter: number): Promise<Buffer | null> {
  for (const dir of STATIC_DIRS) {
    try {
      const buf = await readFile(path.join(dir, `ch-${chapter}.mp3`))
      if (buf.length > 0) return buf
    } catch {
      /* fichier absent dans ce dossier : on essaie le suivant */
    }
  }
  return null
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const raw = url.searchParams.get('chapter') ?? '0'
  const chapter = Number(raw)
  if (!Number.isInteger(chapter) || chapter < 0 || chapter >= NARRATION.length) {
    return Response.json({ error: 'Chapitre invalide' }, { status: 400 })
  }

  const staticAudio = await readStaticChapter(chapter)
  if (staticAudio) {
    return new Response(new Uint8Array(staticAudio), {
      status: 200,
      headers: {
        'content-type': 'audio/mpeg',
        'content-length': String(staticAudio.length),
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    })
  }

  let wav = cache.get(chapter)
  try {
    if (!wav) {
      wav = await synthesizeChapter(chapter)
      cache.set(chapter, wav)
    }
  } catch (err) {
    if (err instanceof BookTtsError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('[book/narration] génération impossible')
    return Response.json({ error: 'Narration indisponible' }, { status: 502 })
  }

  return new Response(new Uint8Array(wav), {
    status: 200,
    headers: {
      'content-type': 'audio/wav',
      'content-length': String(wav.length),
      'cache-control': 'public, max-age=3600',
    },
  })
}
