/**
 * Pure WebAudio poetic solo piano & gentle ambient strings synthesizer
 * modeled after Kyoto Animation / Makoto Shinkai lyrical piano soundtracks.
 * 100% offline APK-safe (zero external audio downloads, instant fade-in/out).
 */

type Mood = 'prologue' | 'finale'

class CinemaAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private timerId: number | null = null
  private step = 0
  private muted = false
  private running = false
  private currentMood: Mood = 'prologue'

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.0001
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    return this.ctx
  }

  private playPianoNote(freq: number, startTime: number, duration: number, velocity: number) {
    if (!this.ctx || !this.masterGain) return
    const osc1 = this.ctx.createOscillator()
    const osc2 = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()

    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc1.frequency.setValueAtTime(freq, startTime)
    osc2.frequency.setValueAtTime(freq * 2, startTime)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2200, startTime)
    filter.frequency.exponentialRampToValueAtTime(620, startTime + duration)

    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(velocity, startTime + 0.025)
    gain.gain.exponentialRampToValueAtTime(velocity * 0.32, startTime + duration * 0.45)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

    const harmGain = this.ctx.createGain()
    harmGain.gain.value = 0.22

    osc1.connect(filter)
    osc2.connect(harmGain)
    harmGain.connect(filter)
    filter.connect(gain)
    gain.connect(this.masterGain)

    osc1.start(startTime)
    osc2.start(startTime)
    osc1.stop(startTime + duration + 0.06)
    osc2.stop(startTime + duration + 0.06)
  }

  private playStringPad(freqs: number[], startTime: number, duration: number, velocity: number) {
    if (!this.ctx || !this.masterGain) return
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      const filter = this.ctx.createBiquadFilter()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, startTime)
      filter.type = 'lowpass'
      filter.frequency.value = 900

      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.linearRampToValueAtTime(velocity, startTime + duration * 0.35)
      gain.gain.linearRampToValueAtTime(0.0001, startTime + duration)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(this.masterGain)

      osc.start(startTime)
      osc.stop(startTime + duration + 0.05)
    }
  }

  public start(mood: Mood) {
    this.stop()
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return

    this.currentMood = mood
    this.running = true
    this.step = 0

    const now = ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(0.0001, now)
    this.masterGain.gain.linearRampToValueAtTime(this.muted ? 0.0001 : 0.32, now + 0.9)

    // Prologue: wistful D minor / F major solo piano
    const prologueMelody = [
      293.66, 440.0, 523.25, 587.33, // Dm9
      261.63, 392.0, 493.88, 523.25, // Cmaj7
      233.08, 349.23, 440.0, 523.25, // Bbmaj7
      220.0, 329.63, 440.0, 493.88, // A sus4 -> resolve
    ]
    const prologuePads: number[][] = [
      [146.83, 220.0, 349.23],
      [130.81, 196.0, 329.63],
      [116.54, 174.61, 293.66],
      [110.0, 164.81, 261.63],
    ]

    // Finale: luminous D major / G major Makoto-Shinkai sunlit piano + warm strings
    const finaleMelody = [
      293.66, 369.99, 440.0, 587.33, 659.25, 587.33, // Dadd9
      196.0, 293.66, 369.99, 493.88, 587.33, 493.88, // Gmaj7
      246.94, 369.99, 440.0, 587.33, 739.99, 659.25, // Bm7(9)
      220.0, 329.63, 440.0, 554.37, 659.25, 587.33, // Aadd9
    ]
    const finalePads: number[][] = [
      [146.83, 220.0, 369.99],
      [196.0, 293.66, 493.88],
      [123.47, 246.94, 369.99],
      [110.0, 220.0, 329.63],
    ]

    const tick = () => {
      if (!this.running || !this.ctx) return
      const t = this.ctx.currentTime + 0.04
      if (this.currentMood === 'prologue') {
        const note = prologueMelody[this.step % prologueMelody.length]
        this.playPianoNote(note, t, 2.6, 0.24)
        if (this.step % 4 === 0) {
          const padIdx = Math.floor(this.step / 4) % prologuePads.length
          this.playStringPad(prologuePads[padIdx], t, 3.8, 0.065)
        }
      } else {
        const note = finaleMelody[this.step % finaleMelody.length]
        this.playPianoNote(note, t, 2.9, 0.26)
        if (this.step % 6 === 0) {
          const padIdx = Math.floor(this.step / 6) % finalePads.length
          this.playStringPad(finalePads[padIdx], t, 4.4, 0.085)
        }
        // Subtle crystalline bell shimmer on climax high notes
        if (this.step % 6 === 4) {
          this.playPianoNote(note * 2, t + 0.12, 1.8, 0.06)
        }
      }
      this.step += 1
    }

    tick()
    this.timerId = window.setInterval(tick, mood === 'prologue' ? 920 : 760)
  }

  public setMuted(muted: boolean) {
    this.muted = muted
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.32, now + 0.25)
    }
  }

  public isMuted() {
    return this.muted
  }

  public stop() {
    this.running = false
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.35)
    }
  }
}

export const cinemaAudio = new CinemaAudioEngine()
