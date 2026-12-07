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
  const masterGain = ctx.createGain()
  masterGain.gain.setValueAtTime(0.9, now)
  masterGain.connect(ctx.destination)

  // Qısa səs-küy buferi (daşların toqquşma və sürüşmə teksturası üçün)
  const sampleRate = ctx.sampleRate
  const clickBuffer = ctx.createBuffer(1, Math.floor(sampleRate * 0.045), sampleRate)
  const clickData = clickBuffer.getChannelData(0)
  for (let i = 0; i < clickData.length; i++) {
    clickData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.012))
  }

  // Masa üzərində daşların sürüşmə xışıltısı
  const slideDuration = 1.32
  const slideBuffer = ctx.createBuffer(1, Math.floor(sampleRate * slideDuration), sampleRate)
  const slideData = slideBuffer.getChannelData(0)
  for (let i = 0; i < slideData.length; i++) {
    const t = i / slideData.length
    const env = Math.sin(Math.PI * t)
    slideData[i] = (Math.random() * 2 - 1) * env * 0.35
  }

  const slideSrc = ctx.createBufferSource()
  slideSrc.buffer = slideBuffer
  const slideFilter = ctx.createBiquadFilter()
  slideFilter.type = 'bandpass'
  slideFilter.frequency.setValueAtTime(720, now + 0.04)
  slideFilter.Q.setValueAtTime(1.8, now + 0.04)

  const slideGain = ctx.createGain()
  slideGain.gain.setValueAtTime(0.001, now)
  slideGain.gain.linearRampToValueAtTime(0.055, now + 0.25)
  slideGain.gain.linearRampToValueAtTime(0.045, now + 1.15)
  slideGain.gain.exponentialRampToValueAtTime(0.001, now + 1.38)

  slideSrc.connect(slideFilter)
  slideFilter.connect(slideGain)
  slideGain.connect(masterGain)
  slideSrc.start(now + 0.04)
  slideSrc.stop(now + 1.4)

  // 18 ardıcıl daş toqquşması (təbii ritm və ton dəyişikliyi ilə)
  let cursor = 0.04
  for (let i = 0; i < 18; i++) {
    const t = now + cursor
    const intensity = 0.65 + Math.random() * 0.55

    // 1. Sərt daş çıqqıltısı (yüksək tezlikli rezonans)
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    const startFreq = 1150 + Math.random() * 900
    osc.type = i % 2 === 0 ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(startFreq, t)
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.42, t + 0.03)

    oscGain.gain.setValueAtTime(0.13 * intensity, t)
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.034)

    osc.connect(oscGain)
    oscGain.connect(masterGain)
    osc.start(t)
    osc.stop(t + 0.038)

    // 2. Daşların bir-birinə dəymə zərbəsi (bandpass noise)
    const noiseSrc = ctx.createBufferSource()
    noiseSrc.buffer = clickBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1750 + Math.random() * 1450, t)
    filter.Q.setValueAtTime(3.0, t)

    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(0.22 * intensity, t)
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038)

    noiseSrc.connect(filter)
    filter.connect(nGain)
    nGain.connect(masterGain)
    noiseSrc.start(t)
    noiseSrc.stop(t + 0.042)

    // 3. Masa taxtasına dəyən alt ton
    if (i % 2 === 0) {
      const thud = ctx.createOscillator()
      const thudGain = ctx.createGain()
      thud.type = 'sine'
      thud.frequency.setValueAtTime(215 + Math.random() * 45, t)
      thud.frequency.exponentialRampToValueAtTime(85, t + 0.04)

      thudGain.gain.setValueAtTime(0.08 * intensity, t)
      thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045)

      thud.connect(thudGain)
      thudGain.connect(masterGain)
      thud.start(t)
      thud.stop(t + 0.048)
    }

    cursor += 0.052 + Math.random() * 0.045
    if (cursor > 1.34) break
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