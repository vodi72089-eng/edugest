/* ──────────────────────────────────────────────────────────────────────────
 * Son de tourne-page du livre Kelasi 360 (Web Audio, sans fichier).
 *
 * Un souffle de papier bref et feutré : bruit blanc filtré en bande passante
 * qui balaie les médiums, avec une petite traînée aiguë pour le « frouch ».
 * Le contexte audio n'est créé qu'au premier feuilletage (donc après une
 * interaction) et n'émet rien tant que le navigateur ne l'autorise pas.
 * ────────────────────────────────────────────────────────────────────────── */

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
let lastAt = 0

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (ctx) return ctx
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!Ctor) return null
  try {
    ctx = new Ctor()
  } catch {
    return null
  }
  return ctx
}

function getNoise(audio: AudioContext): AudioBuffer {
  if (noise) return noise
  const len = Math.floor(audio.sampleRate * 0.5)
  const buf = audio.createBuffer(1, len, audio.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  noise = buf
  return buf
}

/**
 * Joue un tourne-page discret. `strength` (0,6 → 1,2) module le volume pour
 * distinguer un glissement posé d'un feuilletage vif. Throttle : 170 ms.
 */
export function playPageTurn(strength = 1) {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0
  if (nowMs - lastAt < 170) return
  lastAt = nowMs

  const audio = getContext()
  if (!audio) return
  if (audio.state === 'suspended') void audio.resume().catch(() => {})

  const t = audio.currentTime
  const gain = Math.max(0.55, Math.min(1.25, strength))
  const src = audio.createBufferSource()
  src.buffer = getNoise(audio)

  // Couche principale : balayage de papier (bande passante qui monte puis retombe).
  const band = audio.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 0.9
  band.frequency.setValueAtTime(620, t)
  band.frequency.exponentialRampToValueAtTime(1900, t + 0.11)
  band.frequency.exponentialRampToValueAtTime(540, t + 0.4)

  const env = audio.createGain()
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(0.14 * gain, t + 0.02 + 0.012 * gain)
  env.gain.exponentialRampToValueAtTime(0.045 * gain, t + 0.14)
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)

  src.connect(band)
  band.connect(env)
  env.connect(audio.destination)
  src.start(t)
  src.stop(t + 0.46)

  // Couche aiguë : le frouch du papier, très court, juste après l'attaque.
  const air = audio.createBufferSource()
  air.buffer = src.buffer
  const high = audio.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 2600
  const airEnv = audio.createGain()
  airEnv.gain.setValueAtTime(0.0001, t + 0.035)
  airEnv.gain.exponentialRampToValueAtTime(0.032 * gain, t + 0.06)
  airEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
  air.connect(high)
  high.connect(airEnv)
  airEnv.connect(audio.destination)
  air.start(t + 0.03)
  air.stop(t + 0.22)
}
