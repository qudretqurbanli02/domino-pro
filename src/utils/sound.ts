let audioCtx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (AudioContextClass) {
      audioCtx = new AudioContextClass()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playTilePlaceSound(enabled: boolean) {
  if (!enabled) return
  const ctx = getContext()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'triangle'
  osc.frequency.setValueAtTime(340, now)
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.065)

  gain.gain.setValueAtTime(0.28, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + 0.08)
}

export function playDrawSound(enabled: boolean) {
  if (!enabled) return
  const ctx = getContext()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'sine'
  osc.frequency.setValueAtTime(520, now)
  osc.frequency.exponentialRampToValueAtTime(680, now + 0.06)

  gain.gain.setValueAtTime(0.14, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + 0.075)
}

export function playInvalidSound(enabled: boolean) {
  if (!enabled) return
  const ctx = getContext()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(150, now)
  osc.frequency.linearRampToValueAtTime(120, now + 0.12)

  gain.gain.setValueAtTime(0.12, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + 0.14)
}

export function playWinSound(enabled: boolean) {
  if (!enabled) return
  const ctx = getContext()
  if (!ctx) return

  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((freq, i) => {
    const now = ctx.currentTime + i * 0.09
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)

    gain.gain.setValueAtTime(0.18, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.26)
  })
}

export function playShuffleSound(enabled: boolean): () => void {
  if (!enabled) return () => {}
  const ctx = getContext()
  if (!ctx) return () => {}

  const now = ctx.currentTime
  const sampleRate = ctx.sampleRate
  const masterGain = ctx.createGain()
  masterGain.gain.setValueAtTime(0.95, now)
  masterGain.connect(ctx.destination)

  // Sərt domino daşı zərbəsi üçün qısa impuls buferi (elektron ton olmadan)
  const impulseLen = Math.floor(sampleRate * 0.032)
  const impulseBuffer = ctx.createBuffer(1, impulseLen, sampleRate)
  const impulseData = impulseBuffer.getChannelData(0)
  for (let i = 0; i < impulseLen; i++) {
    const env = Math.exp(-i / (sampleRate * 0.0038))
    impulseData[i] = (Math.random() * 2 - 1) * env
  }

  // Masa səthində daşların sürüşmə sürtünməsi (4 hərəkət dalğasına sinxron)
  const slideTotal = 1.52
  const slideBuffer = ctx.createBuffer(1, Math.floor(sampleRate * slideTotal), sampleRate)
  const slideData = slideBuffer.getChannelData(0)
  for (let i = 0; i < slideData.length; i++) {
    const t = i / sampleRate
    // 4 animasiya fazasına uyğun sürtünmə dalğaları
    const wave1 = Math.exp(-Math.pow((t - 0.22) / 0.14, 2)) * 0.85
    const wave2 = Math.exp(-Math.pow((t - 0.60) / 0.16, 2)) * 1.0
    const wave3 = Math.exp(-Math.pow((t - 0.98) / 0.15, 2)) * 0.9
    const wave4 = Math.exp(-Math.pow((t - 1.32) / 0.11, 2)) * 0.55
    const envelope = wave1 + wave2 + wave3 + wave4
    slideData[i] = (Math.random() * 2 - 1) * envelope
  }

  const slideSrc = ctx.createBufferSource()
  slideSrc.buffer = slideBuffer

  const slideBand = ctx.createBiquadFilter()
  slideBand.type = 'bandpass'
  slideBand.frequency.setValueAtTime(640, now)
  slideBand.Q.setValueAtTime(1.4, now)

  const slideGain = ctx.createGain()
  slideGain.gain.setValueAtTime(0.065, now)

  slideSrc.connect(slideBand)
  slideBand.connect(slideGain)
  slideGain.connect(masterGain)
  slideSrc.start(now)
  slideSrc.stop(now + slideTotal)

  // Real daş toqquşması funksiyası (iki ağır daşın kənarlarının dəyməsi + mikro-səkmə)
  const triggerTileClack = (time: number, strength: number, pitchShift: number) => {
    const freqs = [2350 * pitchShift, 4150 * pitchShift, 6450 * pitchShift]
    const weights = [0.55, 0.35, 0.2]

    freqs.forEach((freq, idx) => {
      const src = ctx.createBufferSource()
      src.buffer = impulseBuffer

      const res = ctx.createBiquadFilter()
      res.type = 'bandpass'
      res.frequency.setValueAtTime(freq, time)
      res.Q.setValueAtTime(15 + idx * 4, time)

      const g = ctx.createGain()
      g.gain.setValueAtTime(strength * weights[idx], time)
      g.gain.exponentialRampToValueAtTime(0.0008, time + 0.028)

      src.connect(res)
      res.connect(g)
      g.connect(masterGain)
      src.start(time)
      src.stop(time + 0.031)
    })

    // Masa səthinə dəyən aşağı tezlikli taxta/mahud zərbəsi
    const bodySrc = ctx.createBufferSource()
    bodySrc.buffer = impulseBuffer
    const lowFilter = ctx.createBiquadFilter()
    lowFilter.type = 'bandpass'
    lowFilter.frequency.setValueAtTime(290 * pitchShift, time)
    lowFilter.Q.setValueAtTime(3.2, time)

    const bodyGain = ctx.createGain()
    bodyGain.gain.setValueAtTime(strength * 0.42, time)
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03)

    bodySrc.connect(lowFilter)
    lowFilter.connect(bodyGain)
    bodyGain.connect(masterGain)
    bodySrc.start(time)
    bodySrc.stop(time + 0.032)
  }

  // 4 hərəkət fazasına sinxronlaşdırılmış real toqquşma ardıcıllığı (cəmi 1.50 saniyə)
  const collisionTimeline: Array<{ offset: number; strength: number }> = [
    // Faza 1: Daşlar mərkəzdən açılır (0.06s - 0.36s)
    { offset: 0.06, strength: 0.55 },
    { offset: 0.14, strength: 0.72 },
    { offset: 0.21, strength: 0.85 },
    { offset: 0.29, strength: 0.68 },
    { offset: 0.36, strength: 0.78 },

    // Faza 2: Ən sıx qarışma dalğası (0.44s - 0.78s)
    { offset: 0.44, strength: 0.92 },
    { offset: 0.50, strength: 0.76 },
    { offset: 0.56, strength: 0.98 },
    { offset: 0.63, strength: 0.84 },
    { offset: 0.70, strength: 0.90 },
    { offset: 0.77, strength: 0.72 },

    // Faza 3: Əks istiqamətdə qarışma (0.85s - 1.15s)
    { offset: 0.85, strength: 0.88 },
    { offset: 0.92, strength: 0.74 },
    { offset: 1.00, strength: 0.82 },
    { offset: 1.08, strength: 0.68 },
    { offset: 1.15, strength: 0.62 },

    // Faza 4: Yavaşlama və masada dayanma (1.24s - 1.46s)
    { offset: 1.24, strength: 0.52 },
    { offset: 1.35, strength: 0.40 },
    { offset: 1.46, strength: 0.28 },
  ]

  for (const hit of collisionTimeline) {
    const jitter = (Math.random() - 0.5) * 0.014
    const hitTime = now + Math.max(0.02, hit.offset + jitter)
    const pitchShift = 0.92 + Math.random() * 0.16
    triggerTileClack(hitTime, hit.strength, pitchShift)

    // Güclü toqquşmalarda 14ms sonra daşın ikinci mikro-səkməsi
    if (hit.strength > 0.75) {
      triggerTileClack(hitTime + 0.014, hit.strength * 0.36, pitchShift * 1.05)
    }
  }

  return () => {
    try {
      masterGain.gain.setValueAtTime(0, ctx.currentTime)
      masterGain.disconnect()
    } catch {
      // ignore audio cleanup errors
    }
  }
}