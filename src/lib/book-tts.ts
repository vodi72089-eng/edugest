/* ──────────────────────────────────────────────────────────────────────────
 * Narration du livre Kelasi 360 — Gemini TTS (côté serveur uniquement).
 *
 * La clé API n'est lue que dans process.env.GEMINI_TTS_API_KEY et n'est
 * jamais renvoyée au client ni journalisée. Les chapitres pré-générés vivent
 * dans public/book/audio/ch-N.mp3 ; la route API ne sollicite Gemini que si
 * aucun fichier n'existe pour le chapitre demandé.
 * ────────────────────────────────────────────────────────────────────────── */

import { NARRATION } from '@/components/landing/book/narration'

export const BOOK_TTS_MODEL =
  process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts'
/** Voix « Soft » de Gemini : douce, posée, chaleureuse. */
export const BOOK_TTS_VOICE = process.env.GEMINI_TTS_VOICE || 'Achernar'

/** Style de lecture : consigne de ton, puis le texte à lire tel quel. */
const STYLE_PROMPT =
  "Lis le texte en français avec une voix douce, calme et chaleureuse, " +
  "comme une lecture du soir. Prends un rythme posé et régulier, avec des " +
  "pauses naturelles entre les phrases et les paragraphes. Ne prononce pas " +
  "ces consignes : lis uniquement le texte qui suit.\n\n"

export class BookTtsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'BookTtsError'
  }
}

/** Texte parlé d'un chapitre (ses paragraphes dans l'ordre du livre). */
export function chapterScript(chapter: number): string | null {
  const ch = NARRATION[chapter]
  if (!ch) return null
  return ch.paragraphs.join('\n\n')
}

/** PCM 16 bits little-endian mono 24 kHz → WAV enveloppé (prêt pour <audio>). */
export function pcmToWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const channels = 1
  const bits = 16
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE((sampleRate * channels * bits) / 8, 28)
  header.writeUInt16LE((channels * bits) / 8, 32)
  header.writeUInt16LE(bits, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/** Décode le base64 renvoyé par Gemini en PCM 16 bits (rate de la réponse). */
function decodeAudioPayload(base64: string): { pcm: Buffer; rate: number } {
  const pcm = Buffer.from(base64, 'base64')
  if (pcm.length < 2) throw new BookTtsError('Réponse audio vide', 502)
  return { pcm, rate: 24000 }
}

/**
 * Génère la narration d'un chapitre via Gemini TTS.
 * Retourne un WAV mono 16 bits — jamais la clé, jamais l'URL complète.
 */
export async function synthesizeChapter(chapter: number): Promise<Buffer> {
  const apiKey = process.env.GEMINI_TTS_API_KEY
  if (!apiKey) {
    throw new BookTtsError('Narration indisponible : clé TTS non configurée', 503)
  }
  const script = chapterScript(chapter)
  if (script === null) {
    throw new BookTtsError('Chapitre introuvable', 404)
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${encodeURIComponent(BOOK_TTS_MODEL)}:generateContent`

  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: STYLE_PROMPT + script }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: BOOK_TTS_VOICE },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    throw new BookTtsError('Service de narration injoignable', 502)
  }

  if (!res.ok) {
    // On ne relaie jamais le corps brut (il peut contenir des détails internes).
    const status = res.status === 429 ? 429 : 502
    throw new BookTtsError(
      status === 429
        ? 'Narration momentanément saturée, réessayez plus tard'
        : 'Échec de la génération de la narration',
      status,
    )
  }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new BookTtsError('Réponse de narration illisible', 502)
  }
  const candidates = (json as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }> }).candidates
  const parts = candidates?.[0]?.content?.parts ?? []
  const inline = parts.find((p) => p?.inlineData?.data)?.inlineData
  if (!inline?.data) {
    throw new BookTtsError('Réponse de narration sans audio', 502)
  }
  const { pcm, rate } = decodeAudioPayload(inline.data)
  return pcmToWav(pcm, rate)
}
