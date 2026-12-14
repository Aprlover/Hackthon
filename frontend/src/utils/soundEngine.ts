/**
 * Lightweight zero-asset procedural Web Audio synthesizer for Calculus Gambit.
 * Produces crisp marble chess clicks, metallic parry CLANGs, obsidian stone shatters,
 * anime slash sweeps, and comic page pops with zero external audio files.
 */

class SoundEngine {
  private ctx: AudioContext | null = null
  private muted = false

  public isMuted(): boolean {
    return this.muted
  }

  public setMuted(m: boolean): void {
    this.muted = m
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  /** Crisp weighted porcelain-on-marble chess piece placement click */
  public playMoveClick(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(340, now)
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.065)

    gain.gain.setValueAtTime(0.24, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.085)
  }

  /** Metallic shield parry / near-miss CLANG! */
  public playShieldClang(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    const freqs = [980, 1475, 2210]
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = i === 0 ? 'square' : 'triangle'
      osc.frequency.setValueAtTime(f, now)
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.28)

      gain.gain.setValueAtTime(0.11 / (i + 1), now)
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.3)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.32)
    })
  }

  /** Heavy obsidian chess piece shatter + sub-bass impact */
  public playStoneShatter(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Sub impact punch
    const sub = ctx.createOscillator()
    const subGain = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(140, now)
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.24)
    subGain.gain.setValueAtTime(0.32, now)
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26)
    sub.connect(subGain)
    subGain.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.28)

    // Filtered noise burst for marble/obsidian shatter shards
    const bufLen = Math.floor(ctx.sampleRate * 0.36)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.11))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1600, now)
    filter.Q.setValueAtTime(0.8, now)
    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(0.28, now)
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36)

    noise.connect(filter)
    filter.connect(nGain)
    nGain.connect(ctx.destination)
    noise.start(now)
  }

  /** Low ominous enemy counter / timeout punish thud */
  public playEnemyPunish(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(115, now)
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28)

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(360, now)

    gain.gain.setValueAtTime(0.22, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3)

    osc.connect(lp)
    lp.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.32)
  }

  /** Dramatic anime slash + resonance chord for Execution Finisher */
  public playFinisherSlash(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // High kinetic blade whoosh
    const bufLen = Math.floor(ctx.sampleRate * 0.28)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(500, now)
    bp.frequency.exponentialRampToValueAtTime(3800, now + 0.14)
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.28)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.26, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    src.connect(bp)
    bp.connect(g)
    g.connect(ctx.destination)
    src.start(now)

    // Victory resonance fifth chord
    ;[523.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const og = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, now + 0.06)
      og.gain.setValueAtTime(0.08 / (idx + 1), now + 0.06)
      og.gain.exponentialRampToValueAtTime(0.0008, now + 0.65)
      osc.connect(og)
      og.connect(ctx.destination)
      osc.start(now + 0.06)
      osc.stop(now + 0.68)
    })
  }

  /** Escalating anime blade slash whose pitch rises across multi-hit combo steps (1, 2, 3) */
  public playComboSlash(step = 1): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    const pitchMul = 1 + (Math.max(1, Math.min(4, step)) - 1) * 0.24

    // Crisp filtered noise whoosh
    const bufLen = Math.floor(ctx.sampleRate * 0.16)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(750 * pitchMul, now)
    bp.frequency.exponentialRampToValueAtTime(3400 * pitchMul, now + 0.08)
    bp.frequency.exponentialRampToValueAtTime(1100 * pitchMul, now + 0.16)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.24, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    src.connect(bp)
    bp.connect(g)
    g.connect(ctx.destination)
    src.start(now)

    // Rising crystalline chime ping for satisfying combo escalation
    const osc = ctx.createOscillator()
    const og = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(520 * pitchMul, now)
    osc.frequency.exponentialRampToValueAtTime(780 * pitchMul, now + 0.12)
    og.gain.setValueAtTime(0.11, now)
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
    osc.connect(og)
    og.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.19)
  }

  /** Synchronized back-rank White Guard Pawn laser volley */
  public playAssistVolley(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    ;[0, 0.045, 0.09].forEach((offset, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(1120 + idx * 180, now + offset)
      osc.frequency.exponentialRampToValueAtTime(380, now + offset + 0.14)
      gain.gain.setValueAtTime(0.09, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.16)
    })
  }

  /** Heavenly Axiom Pillar descent sub-boom + golden harmonic */
  public playHeavenPillar(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    const sub = ctx.createOscillator()
    const sg = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(190, now)
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.42)
    sg.gain.setValueAtTime(0.3, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.44)
    sub.connect(sg)
    sg.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.45)

    ;[440, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, now + 0.03)
      g.gain.setValueAtTime(0.075 / (i + 1), now + 0.03)
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(now + 0.03)
      osc.stop(now + 0.5)
    })
  }

  /** Crimson trap rune snap warning */
  public playTrapSnap(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(320, now)
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18)
    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.21)
  }

  /** Crisp comic panel reveal snap */
  public playComicPop(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(280, now)
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.07)
    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.095)
  }
}

export const soundEngine = new SoundEngine()
