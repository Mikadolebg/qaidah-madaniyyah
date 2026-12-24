export type Effect = 'right' | 'wrong'

interface Tap {
  /** début, en secondes après la réponse */
  readonly at: number
  readonly length: number
  /** hauteur au début puis à la fin, en hertz */
  readonly from: number
  readonly to: number
  readonly wave: OscillatorType
  readonly gain: number
}

/** Durée maximale d'un bruit : la voix reprend après. */
export const EFFECT_MS = 350

/** Son réveillé trop tard (retour d'appel, téléphone lent) : mieux vaut pas de bruit qu'un bruit sur la voix. */
const LATE_MS = 300

const ATTACK_S = 0.006
const SILENCE = 0.0001

/** Deux petits coups secs : ils montent pour une réussite, descendent pour une erreur. */
const TAPS: Readonly<Record<Effect, readonly Tap[]>> = {
  right: [
    { at: 0, length: 0.09, from: 880, to: 880, wave: 'sine', gain: 0.3 },
    { at: 0.1, length: 0.2, from: 1320, to: 1320, wave: 'sine', gain: 0.3 },
  ],
  wrong: [
    { at: 0, length: 0.12, from: 420, to: 330, wave: 'triangle', gain: 0.45 },
    { at: 0.14, length: 0.19, from: 300, to: 210, wave: 'triangle', gain: 0.45 },
  ],
}

function tap(context: AudioContext, { at, length, from, to, wave, gain }: Tap): void {
  const start = context.currentTime + at
  const end = start + length
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.type = wave
  tone.frequency.setValueAtTime(from, start)
  tone.frequency.exponentialRampToValueAtTime(to, end)
  // montée et descente douces : sans elles, le haut-parleur claque
  volume.gain.setValueAtTime(SILENCE, start)
  volume.gain.linearRampToValueAtTime(gain, start + ATTACK_S)
  volume.gain.exponentialRampToValueAtTime(SILENCE, end)
  tone.connect(volume).connect(context.destination)
  tone.start(start)
  tone.stop(end)
}

/** Petits bruits du quiz, fabriqués par le navigateur : aucun fichier à charger. */
export class Effects {
  private context: AudioContext | undefined

  /** À appeler pendant un clic : les navigateurs refusent sinon d'ouvrir le son. */
  async play(effect: Effect): Promise<void> {
    const asked = performance.now()
    try {
      const context = (this.context ??= new AudioContext())
      if (context.state !== 'running') await context.resume()
      if (performance.now() - asked > LATE_MS) return
      for (const part of TAPS[effect]) tap(context, part)
    } catch (error) {
      console.warn('Bruit du quiz indisponible', error)
    }
  }
}
