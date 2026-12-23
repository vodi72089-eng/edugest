/* ──────────────────────────────────────────────────────────────────────────
 * Lecture vocale du livre Kelasi 360 + fond musical doux.
 *
 * - NARRATION : le texte parlé, chapitre par chapitre, aligné sur les
 *   doubles pages de la scène (spread 0 → 4).
 * - pickFrenchVoice / splitForSpeech : voix française du navigateur et
 *   découpage en phrases courtes (les longs énoncés sont coupés par Chrome).
 * - AmbientScore : nappe Web Audio très discrète (accords tenus + notes
 *   cristallines espacées), créée et arrêtée par le bouton « Lire le livre ».
 * ────────────────────────────────────────────────────────────────────────── */

export type NarrationChapter = {
  /** Double page de la scène à afficher pendant la lecture (0 → 4). */
  spread: number
  /** Libellé court affiché dans le bouton pendant la lecture. */
  label: string
  paragraphs: string[]
}

export const NARRATION: NarrationChapter[] = [
  {
    spread: 0,
    label: 'Ouverture · Sommaire',
    paragraphs: [
      "Kelasi 360, le registre de votre école.",
      "Ici, les registres d'une école se tiennent comme un livre de comptes : chaque page a sa place, chaque écriture est datée, et rien ne se perd.",
      "Chapitre premier : les élèves, d'abord. Un dossier par élève, une classe par niveau, un bulletin par trimestre. La direction saisit une fois, et tout le reste suit.",
      "Identité, tuteur, classe, scolarité : la fiche de l'élève tient sur une page. Vous pouvez reprendre la liste de l'école depuis un tableur, sans tout ressaisir.",
      "Les notes sont calculées, puis verrouillées : un bulletin ne change plus après impression. Maternelle, primaire, secondaire : chaque système garde ses niveaux et ses options.",
      "Une seule saisie suffit : le bulletin, le relevé et la fiche parent se remplissent ensemble.",
    ],
  },
  {
    spread: 1,
    label: 'Chapitre II · Paiements',
    paragraphs: [
      "Chapitre deux : l'argent arrive chez vous.",
      "Kelasi 360 n'encaisse rien pour son compte. Chaque paiement va directement sur le compte de l'école.",
      "Le parent paie par Mobile Money depuis son téléphone. Le paiement est confirmé, puis inscrit au grand livre. Espèces, virement ou dépôt : la caisse déclare l'encaissement, la direction le rapproche.",
      "Les fonds ne transitent jamais par Kelasi 360 : nous tenons les écritures, pas l'argent. Chaque transaction Mobile Money se rapproche d'un reçu en un clic.",
    ],
  },
  {
    spread: 2,
    label: 'Chapitre III · WhatsApp',
    paragraphs: [
      "Chapitre trois : un numéro par école.",
      "Chaque école connecte son propre numéro WhatsApp. Le numéro de l'école A n'apparaît jamais chez l'école B.",
      "Un code à usage unique est envoyé par le numéro de la plateforme, jamais par celui d'une autre école. Bulletins, absences, rappels : les parents reçoivent les messages du numéro de leur école.",
      "Une session par école, isolée sur le serveur : se connecter ne déconnecte aucune autre école. Un parent qui répond au message de l'école écrit à l'école.",
      "Un numéro par école, une session par école, aucune exception.",
    ],
  },
  {
    spread: 3,
    label: 'Chapitre IV · Pilotage',
    paragraphs: [
      "Chapitre quatre : tout tient dans le même registre.",
      "Des rôles précis, un journal d'audit lisible, des indicateurs à jour : la direction voit l'école telle qu'elle est.",
      "Direction, secrétariat, caisse, discipline, enseignants, parents : chacun voit ce qui le concerne. Qui a modifié quoi, quand : les actions sensibles laissent une trace consultable.",
      "Plusieurs établissements peuvent être réunis dans un espace réseau, avec leurs propres registres. Et chaque requête est vérifiée par le serveur, jamais uniquement dans le navigateur.",
      "Le registre public se consulte plus bas, comme une page de l'école.",
    ],
  },
  {
    spread: 4,
    label: 'Épilogue · Ouvrez votre registre',
    paragraphs: [
      "Épilogue : ouvrez votre registre.",
      "Créez l'espace de votre école, importez vos élèves, invitez les parents. Le reste se remplit au fil de l'année.",
      "Édition 2026. Kelasi 360, gestion scolaire : écoles, élèves, paiements. Merci de votre écoute.",
    ],
  },
]

/** Découpe un paragraphe en phrases assez courtes pour la synthèse vocale. */
export function splitForSpeech(text: string): string[] {
  const out: string[] = []
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…])\s+/)
  for (const sentence of sentences) {
    if (sentence.length <= 170) {
      out.push(sentence)
      continue
    }
    // Phrase longue : on coupe aux virgules / points-virgules, puis aux espaces.
    let rest = sentence
    while (rest.length > 170) {
      let cut = -1
      const slice = rest.slice(0, 170)
      for (const sep of ['; ', ', ', ' : ']) {
        const i = slice.lastIndexOf(sep)
        if (i > cut) cut = i
      }
      if (cut < 60) cut = slice.lastIndexOf(' ')
      if (cut < 40) cut = 170
      out.push(rest.slice(0, cut + 1).trim())
      rest = rest.slice(cut + 1).trim()
    }
    if (rest) out.push(rest)
  }
  return out.filter(Boolean)
}

/** Note une voix française : les voix neuronales / naturelles d'abord. */
function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = (v.name || '').toLowerCase()
  const lang = (v.lang || '').toLowerCase().replace('_', '-')
  let s = 0
  if (lang === 'fr-fr' || lang.startsWith('fr-fr')) s += 4
  else if (lang.startsWith('fr')) s += 1
  // Voix neuronales (Edge « Online (Natural) », Chrome « Google », Apple).
  if (/natural|neural|premium|enhanced/.test(name)) s += 10
  if (/online/.test(name)) s += 2
  if (/google/.test(name)) s += 6
  if (/siri/.test(name)) s += 7
  // Voix françaises chaleureuses, dans l'ordre de préférence.
  if (/denise|eloise|vivienne|brigitte|celine|suzanne|chantal|corinne|lea|manon|audrey|aurelie|amelie|amélie|marie/.test(name)) s += 4
  if (/henri|paul|thierry|yves|remy|rémy|nicolas|thomas|jacques/.test(name)) s += 3
  // Synthèses robotiques à éviter quand une meilleure voix existe.
  if (/espeak|festival|pico|compact/.test(name)) s -= 10
  if (v.localService) s += 1
  if (v.default) s += 0.5
  return s
}

/** Choisit la voix française la plus naturelle parmi celles du navigateur. */
export function pickFrenchVoice(
  synth: SpeechSynthesis,
): SpeechSynthesisVoice | null {
  const voices = synth.getVoices()
  if (!voices.length) return null
  const french = voices.filter((v) =>
    (v.lang || '').toLowerCase().startsWith('fr'),
  )
  if (!french.length) return null
  let best = french[0]
  let bestScore = scoreVoice(best)
  for (let i = 1; i < french.length; i++) {
    const s = scoreVoice(french[i])
    if (s > bestScore) {
      best = french[i]
      bestScore = s
    }
  }
  return best
}

/**
 * Attend brièvement que le navigateur publie sa liste de voix (Chrome la
 * charge de façon asynchrone) avant de choisir la meilleure voix française.
 */
export function waitForFrenchVoice(
  synth: SpeechSynthesis,
  timeoutMs = 1400,
): Promise<SpeechSynthesisVoice | null> {
  const now = pickFrenchVoice(synth)
  if (now) return Promise.resolve(now)
  if (typeof synth.addEventListener !== 'function') {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      synth.removeEventListener('voiceschanged', done)
      resolve(pickFrenchVoice(synth))
    }
    // Filet : même sans voix, on poursuit la lecture (rythme + musique).
    const timer = window.setTimeout(done, timeoutMs)
    synth.addEventListener('voiceschanged', done)
  })
}

/** Durée estimée (ms) d'une phrase lue à la vitesse de narration. */
export function estimateSpeechMs(text: string): number {
  return Math.max(1100, text.length * 66)
}

/** Vitesse de lecture et hauteur : posées, façon lecture à voix haute. */
export const SPEECH_RATE = 0.95
export const SPEECH_PITCH = 1

/* ── Fond musical doux (Web Audio, sans fichier) ────────────────────────── */

// Progression lente et chaleureuse en do majeur (septièmes adoucies).
const CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 329.63], // do majeur 7
  [110.0, 164.81, 196.0, 261.63], // la mineur 7
  [87.31, 130.81, 174.61, 220.0], // fa majeur 7
  [98.0, 146.83, 196.0, 246.94], // sol
  [82.41, 123.47, 164.81, 196.0], // mi mineur 7
  [110.0, 146.83, 174.61, 261.63], // ré mineur 7
]

const MASTER_LEVEL = 0.115
const PAD_LEVEL = 0.062
/** Notes cristallines, dans le registre clair de l'accord courant. */
const BELL_LEVEL = 0.03

export class AmbientScore {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private pad: OscillatorNode[] = []
  private lfo: OscillatorNode | null = null
  private chordTimer = 0
  private bellTimer = 0
  private step = 0

  start() {
    if (this.ctx) return
    const Ctor =
      window.AudioContext ??
      (
        window as unknown as {
          webkitAudioContext?: typeof AudioContext
        }
      ).webkitAudioContext
    if (!Ctor) return
    let ctx: AudioContext
    try {
      ctx = new Ctor()
    } catch {
      return
    }
    this.ctx = ctx
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})

    const master = ctx.createGain()
    master.gain.value = 0.0001
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1500
    filter.Q.value = 0.35
    master.connect(filter)
    filter.connect(ctx.destination)
    this.master = master

    const now = ctx.currentTime
    master.gain.setValueAtTime(0.0001, now)
    master.gain.exponentialRampToValueAtTime(MASTER_LEVEL, now + 2.4)

    this.step = 0
    this.pad = CHORDS[0].map((freq, i) => {
      const osc = ctx.createOscillator()
      osc.type = i % 2 === 0 ? 'sine' : 'triangle'
      osc.frequency.value = freq
      osc.detune.value = i % 2 === 0 ? -5 : 5
      const gain = ctx.createGain()
      gain.gain.value = PAD_LEVEL * (i === 0 ? 1.1 : i === 3 ? 0.7 : 0.9)
      osc.connect(gain)
      gain.connect(master)
      osc.start()
      return osc
    })

    // Nappe qui respire lentement : léger battement de volume (0,07 Hz).
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.07
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.014
    lfo.connect(lfoGain)
    lfoGain.connect(master.gain)
    lfo.start()
    this.lfo = lfo

    this.chordTimer = window.setInterval(() => this.nextChord(), 7200)
    this.bellTimer = window.setInterval(() => this.bell(), 1900)
  }

  private nextChord() {
    const ctx = this.ctx
    if (!ctx || !this.pad.length) return
    this.step = (this.step + 1) % CHORDS.length
    const chord = CHORDS[this.step]
    const t = ctx.currentTime
    this.pad.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(chord[i] ?? chord[0], t, 1.8)
    })
  }

  /** Note cristalline très discrète, piochée dans l'accord courant. */
  private bell() {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const chord = CHORDS[this.step]
    // Toutes les notes restent dans la même gamme : une cloche sur deux
    // reprend la note précédente pour créer une petite mélodie reconnaissable.
    const pool = [chord[1] * 4, chord[2] * 4, chord[3] * 4, chord[0] * 8]
    const freq = pool[Math.floor(Math.random() * pool.length)]
    const t = ctx.currentTime
    // Deux harmoniques douces (fondamentale + octave) pour un timbre de harpe.
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(BELL_LEVEL, t + 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.6)
    osc.connect(gain)
    gain.connect(master)
    osc.start(t)
    osc.stop(t + 3.8)

    const overtone = ctx.createOscillator()
    overtone.type = 'sine'
    overtone.frequency.value = freq * 2
    const overtoneGain = ctx.createGain()
    overtoneGain.gain.setValueAtTime(0.0001, t)
    overtoneGain.gain.exponentialRampToValueAtTime(BELL_LEVEL * 0.28, t + 0.04)
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
    overtone.connect(overtoneGain)
    overtoneGain.connect(master)
    overtone.start(t)
    overtone.stop(t + 2.4)
  }

  stop() {
    window.clearInterval(this.chordTimer)
    window.clearInterval(this.bellTimer)
    this.chordTimer = 0
    this.bellTimer = 0
    const ctx = this.ctx
    const master = this.master
    const lfo = this.lfo
    this.ctx = null
    this.master = null
    this.lfo = null
    this.pad = []
    try {
      lfo?.stop()
    } catch {
      /* oscillateur déjà arrêté */
    }
    if (!ctx || !master) return
    const t = ctx.currentTime
    try {
      master.gain.cancelScheduledValues(t)
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t)
      master.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
    } catch {
      /* contexte déjà fermé */
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {})
    }, 1400)
  }
}
