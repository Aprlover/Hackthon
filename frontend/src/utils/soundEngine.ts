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

  /** Beat 0: Radial glass screen-shatter + deep spatial fracture drop */
  public playGlassShatter(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Sharp crystalline crack burst
    const bufLen = Math.floor(ctx.sampleRate * 0.42)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.085))
      const sparkle = i % 190 < 12 ? 1.5 : 0.7
      data[i] = (Math.random() * 2 - 1) * env * sparkle
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(2200, now)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.32, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
    noise.connect(hp)
    hp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(now)

    // Cascading glass shard pings
    ;[2480, 3120, 3890, 4620, 2940].forEach((freq, idx) => {
      const t = now + idx * 0.032
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t)
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, t + 0.16)
      g.gain.setValueAtTime(0.075, t)
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.18)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.19)
    })

    // Deep fracture thump
    const sub = ctx.createOscillator()
    const sg = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(110, now)
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.34)
    sg.gain.setValueAtTime(0.34, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
    sub.connect(sg)
    sg.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.38)
  }

  /** Beat 1: Opening the Axiom Codex — sacred wind whoosh + luminous resonance */
  public playCodexUnfurl(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Sweeping wind burst
    const bufLen = Math.floor(ctx.sampleRate * 0.65)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI)
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(320, now)
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.32)
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.65)
    bp.Q.setValueAtTime(1.4, now)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.24, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65)
    src.connect(bp)
    bp.connect(g)
    g.connect(ctx.destination)
    src.start(now)

    // Sacred glowing fifth-ninth arpeggio
    ;[293.66, 440, 587.33, 880, 1174.66].forEach((freq, i) => {
      const t = now + i * 0.045
      const osc = ctx.createOscillator()
      const og = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      og.gain.setValueAtTime(0.065, t)
      og.gain.exponentialRampToValueAtTime(0.0008, t + 0.72)
      osc.connect(og)
      og.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.75)
    })
  }

  /** Beat 2: Celestial Crown & Star-Orbit convergence rising tension charge */
  public playOrbitCharge(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Rising dual harmonic synth turbine
    ;[180, 270].forEach((base, i) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = i === 0 ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(base, now)
      osc.frequency.exponentialRampToValueAtTime(base * 4.4, now + 1.05)

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(520, now)
      lp.frequency.exponentialRampToValueAtTime(4200, now + 1.05)

      g.gain.setValueAtTime(0.01, now)
      g.gain.linearRampToValueAtTime(i === 0 ? 0.11 : 0.14, now + 0.92)
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.12)

      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 1.14)
    })
  }

  /** Beat 3: Extreme eye cut-in razor 4-point star glint (ends crisp for hitstop vacuum) */
  public playEyeGlint(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    ;[1567.98, 2349.32, 3135.96].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.025)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + i * 0.025 + 0.14)
      g.gain.setValueAtTime(0.11 / (i + 1), now + i * 0.025)
      g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.025 + 0.24)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(now + i * 0.025)
      osc.stop(now + i * 0.025 + 0.26)
    })
  }

  /** Beat 4/5: Colossal White Chess Crown seismic slam + shockwave crunch */
  public playCrownImpact(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Seismic sub-bass earth-shatter punch
    const sub = ctx.createOscillator()
    const sg = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(175, now)
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.62)
    sg.gain.setValueAtTime(0.46, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.68)
    sub.connect(sg)
    sg.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.7)

    // Heavy low-mid metallic impact transient
    const mid = ctx.createOscillator()
    const mg = ctx.createGain()
    mid.type = 'sawtooth'
    mid.frequency.setValueAtTime(220, now)
    mid.frequency.exponentialRampToValueAtTime(48, now + 0.26)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(950, now)
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.26)
    mg.gain.setValueAtTime(0.28, now)
    mg.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    mid.connect(lp)
    lp.connect(mg)
    mg.connect(ctx.destination)
    mid.start(now)
    mid.stop(now + 0.3)

    // Shattering stone & shockwave noise burst
    const bufLen = Math.floor(ctx.sampleRate * 0.55)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.14))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1350, now)
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.52)
    bp.Q.setValueAtTime(0.6, now)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.36, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
    noise.connect(bp)
    bp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(now)
  }

  /** Beat 6: Pop-art manga climax double detonation */
  public playPopExplosion(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // Punchy secondary boom
    const sub = ctx.createOscillator()
    const sg = ctx.createGain()
    sub.type = 'triangle'
    sub.frequency.setValueAtTime(145, now)
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.44)
    sg.gain.setValueAtTime(0.38, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.46)
    sub.connect(sg)
    sg.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.48)

    // Stylized manga comic crackle + high flash sweep
    const bufLen = Math.floor(ctx.sampleRate * 0.45)
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12))
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(2400, now)
    bp.frequency.exponentialRampToValueAtTime(650, now + 0.42)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.3, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
    noise.connect(bp)
    bp.connect(ng)
    ng.connect(ctx.destination)
    noise.start(now)
  }

  /** Beat 7: Checkmate over-the-shoulder pose slam + noble crystal bell */
  public playCheckmateBell(): void {
    const ctx = this.getCtx()
    if (!ctx) return
    const now = ctx.currentTime

    // HUD plate snap whoosh
    const snap = ctx.createOscillator()
    const snG = ctx.createGain()
    snap.type = 'sawtooth'
    snap.frequency.setValueAtTime(420, now)
    snap.frequency.exponentialRampToValueAtTime(95, now + 0.11)
    snG.gain.setValueAtTime(0.16, now)
    snG.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
    snap.connect(snG)
    snG.connect(ctx.destination)
    snap.start(now)
    snap.stop(now + 0.13)

    // Resonant victory major-ninth chord
    ;[523.25, 659.25, 783.99, 1046.5, 1174.66].forEach((freq, i) => {
      const t = now + 0.04 + i * 0.03
      const osc = ctx.createOscillator()
      const og = ctx.createGain()
      osc.type = i % 2 === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, t)
      og.gain.setValueAtTime(0.078 / (1 + i * 0.25), t)
      og.gain.exponentialRampToValueAtTime(0.0006, t + 1.2)
      osc.connect(og)
      og.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 1.25)
    })
  }
}

export const soundEngine = new SoundEngine()
