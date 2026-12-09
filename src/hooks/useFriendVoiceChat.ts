import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface UseFriendVoiceChatOptions {
  roomId: string
  myRole: 'host' | 'guest' | null
  enabled: boolean
}

type VoiceSignalPayload =
  | { type: 'voice-presence'; sender: 'host' | 'guest'; isMicOn: boolean }
  | { type: 'voice-offer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit }
  | { type: 'voice-answer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit }
  | { type: 'voice-ice'; sender: 'host' | 'guest'; candidate: RTCIceCandidateInit }
  | { type: 'voice-chunk'; sender: 'host' | 'guest'; mime: string; data: string }

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : ''
      const idx = res.indexOf(',')
      resolve(idx >= 0 ? res.slice(idx + 1) : res)
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

export function useFriendVoiceChat({
  roomId,
  myRole,
  enabled,
}: UseFriendVoiceChatOptions) {
  const [isMicOn, setIsMicOn] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isOppMicOn, setIsOppMicOn] = useState(false)
  const [isOppSpeaking, setIsOppSpeaking] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const senderRef = useRef<RTCRtpSender | null>(null)

  const isMicOnRef = useRef(false)
  const isSpeakingRef = useRef(false)
  const p2pConnectedRef = useRef(false)
  const makingOfferRef = useRef(false)
  const ignoreOfferRef = useRef(false)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])

  const audioCtxRef = useRef<AudioContext | null>(null)
  const meterIntervalRef = useRef<number | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const fallbackTimerRef = useRef<number | null>(null)
  const oppSpeakTimeoutRef = useRef<number | null>(null)
  const chunkQueueRef = useRef<Array<{ data: string; mime: string }>>([])
  const playingChunkRef = useRef(false)

  useEffect(() => {
    isMicOnRef.current = isMicOn
  }, [isMicOn])

  const unlockPlayback = useCallback(() => {
    try {
      const el = remoteAudioRef.current
      if (el && el.paused && el.srcObject) {
        void el.play().catch(() => {})
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (AudioCtx) {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx()
        }
        if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => {})
        }
      }
    } catch {
      // ignore autoplay unlock errors
    }
  }, [])

  // İlk istifadəçi toxunuşunda brauzerin səs kilidini aç
  useEffect(() => {
    if (!enabled) return
    const onGesture = () => unlockPlayback()
    window.addEventListener('pointerdown', onGesture, { passive: true })
    return () => window.removeEventListener('pointerdown', onGesture)
  }, [enabled, unlockPlayback])

  const sendSignal = useCallback((payload: VoiceSignalPayload) => {
    const ch = channelRef.current
    if (!ch) return
    void ch.send({
      type: 'broadcast',
      event: 'voice_signal',
      payload,
    })
  }, [])

  const stopRelayRecorder = useCallback(() => {
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = null
    }
    const rec = recorderRef.current
    if (rec) {
      try {
        if (rec.state !== 'inactive') rec.stop()
      } catch {
        // ignore
      }
      recorderRef.current = null
    }
  }, [])

  const startRelayRecorder = useCallback(() => {
    if (recorderRef.current || !localStreamRef.current || !myRole) return
    if (typeof MediaRecorder === 'undefined') return

    const preferredMimes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ]
    const mimeType =
      preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || ''

    try {
      const rec = mimeType
        ? new MediaRecorder(localStreamRef.current, {
            mimeType,
            audioBitsPerSecond: 16000,
          })
        : new MediaRecorder(localStreamRef.current)

      rec.ondataavailable = async (ev) => {
        if (
          !ev.data ||
          ev.data.size < 120 ||
          !isMicOnRef.current ||
          p2pConnectedRef.current ||
          !myRole
        ) {
          return
        }
        try {
          const b64 = await blobToBase64(ev.data)
          sendSignal({
            type: 'voice-chunk',
            sender: myRole,
            mime: ev.data.type || mimeType || 'audio/webm',
            data: b64,
          })
        } catch {
          // ignore encode error
        }
      }

      rec.start(350)
      recorderRef.current = rec
    } catch {
      // MediaRecorder unsupported
    }
  }, [myRole, sendSignal])

  const playNextIncomingChunk = useCallback(() => {
    if (playingChunkRef.current) return
    const next = chunkQueueRef.current.shift()
    if (!next) return
    playingChunkRef.current = true

    try {
      const blob = base64ToBlob(next.data, next.mime)
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.onended = () => {
        URL.revokeObjectURL(url)
        playingChunkRef.current = false
        playNextIncomingChunk()
      }
      audio.onerror = () => {
        URL.revokeObjectURL(url)
        playingChunkRef.current = false
        playNextIncomingChunk()
      }
      void audio.play().catch(() => {
        URL.revokeObjectURL(url)
        playingChunkRef.current = false
        playNextIncomingChunk()
      })
    } catch {
      playingChunkRef.current = false
      playNextIncomingChunk()
    }
  }, [])

  const startLocalMeter = useCallback((stream: MediaStream) => {
    if (meterIntervalRef.current) {
      window.clearInterval(meterIntervalRef.current)
      meterIntervalRef.current = null
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)

      meterIntervalRef.current = window.setInterval(() => {
        if (!isMicOnRef.current) {
          if (isSpeakingRef.current) {
            isSpeakingRef.current = false
            setIsSpeaking(false)
          }
          return
        }
        analyser.getByteFrequencyData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) sum += data[i]
        const avg = sum / data.length
        const active = avg > 14
        if (active !== isSpeakingRef.current) {
          isSpeakingRef.current = active
          setIsSpeaking(active)
        }
      }, 130)
    } catch {
      // ignore audio meter errors
    }
  }, [])

  const flushCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingCandidatesRef.current]
    pendingCandidatesRef.current = []
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c))
      } catch {
        // ignore stale ICE
      }
    }
  }, [])

  // Əsas WebRTC PeerConnection + Supabase Realtime kanalı
  useEffect(() => {
    const sb = supabase
    if (!enabled || !roomId || !myRole || !sb) return

    const polite = myRole === 'guest'
    const pc = new RTCPeerConnection(RTC_CONFIG)
    pcRef.current = pc
    p2pConnectedRef.current = false
    pendingCandidatesRef.current = []

    // Hər iki tərəf audio qəbul edə bilsin (öz mikrofonu bağlı olsa belə dostunu eşitsin)
    const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' })
    senderRef.current = transceiver.sender

    if (localStreamRef.current) {
      const track = localStreamRef.current.getAudioTracks()[0]
      if (track) {
        void transceiver.sender.replaceTrack(track).catch(() => {})
      }
    }

    pc.onnegotiationneeded = async () => {
      try {
        makingOfferRef.current = true
        await pc.setLocalDescription()
        if (pc.localDescription) {
          sendSignal({
            type: 'voice-offer',
            sender: myRole,
            sdp: pc.localDescription,
          })
        }
      } catch {
        // ignore negotiation race
      } finally {
        makingOfferRef.current = false
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal({
          type: 'voice-ice',
          sender: myRole,
          candidate: event.candidate.toJSON(),
        })
      }
    }

    pc.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track])
      const el = remoteAudioRef.current
      if (el) {
        el.srcObject = stream
        void el.play().catch(() => {})
      }
    }

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState
      if (st === 'connected') {
        p2pConnectedRef.current = true
        stopRelayRecorder()
        setVoiceError(null)
      } else if (st === 'failed' || st === 'disconnected') {
        p2pConnectedRef.current = false
        if (isMicOnRef.current) {
          startRelayRecorder()
        }
      }
    }

    const channel = sb.channel(`voice-room-${roomId}`, {
      config: { broadcast: { self: false } },
    })
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'voice_signal' }, async ({ payload }) => {
        const msg = payload as VoiceSignalPayload | undefined
        if (!msg || msg.sender === myRole) return

        if (msg.type === 'voice-presence') {
          setIsOppMicOn(msg.isMicOn)
          if (!msg.isMicOn) setIsOppSpeaking(false)
          return
        }

        if (msg.type === 'voice-chunk') {
          if (p2pConnectedRef.current) return
          setIsOppMicOn(true)
          setIsOppSpeaking(true)
          if (oppSpeakTimeoutRef.current) {
            window.clearTimeout(oppSpeakTimeoutRef.current)
          }
          oppSpeakTimeoutRef.current = window.setTimeout(() => {
            setIsOppSpeaking(false)
          }, 650)

          if (chunkQueueRef.current.length > 6) {
            chunkQueueRef.current.shift()
          }
          chunkQueueRef.current.push({ data: msg.data, mime: msg.mime })
          playNextIncomingChunk()
          return
        }

        if (msg.type === 'voice-offer') {
          try {
            const offerCollision =
              makingOfferRef.current || pc.signalingState !== 'stable'
            ignoreOfferRef.current = !polite && offerCollision
            if (ignoreOfferRef.current) return

            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
            await flushCandidates(pc)
            await pc.setLocalDescription()
            if (pc.localDescription) {
              sendSignal({
                type: 'voice-answer',
                sender: myRole,
                sdp: pc.localDescription,
              })
            }
          } catch {
            // ignore SDP race
          }
          return
        }

        if (msg.type === 'voice-answer') {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
            await flushCandidates(pc)
          } catch {
            // ignore duplicate answer
          }
          return
        }

        if (msg.type === 'voice-ice') {
          if (ignoreOfferRef.current) return
          if (!pc.remoteDescription) {
            pendingCandidatesRef.current.push(msg.candidate)
            return
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate))
          } catch {
            // ignore stale ICE
          }
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          sendSignal({
            type: 'voice-presence',
            sender: myRole,
            isMicOn: isMicOnRef.current,
          })
          // Host ilkin əlaqəni başladır ki, kanal hazır olsun
          if (myRole === 'host' && pc.signalingState === 'stable') {
            try {
              makingOfferRef.current = true
              await pc.setLocalDescription()
              if (pc.localDescription) {
                sendSignal({
                  type: 'voice-offer',
                  sender: myRole,
                  sdp: pc.localDescription,
                })
              }
            } catch {
              // ignore
            } finally {
              makingOfferRef.current = false
            }
          }
        }
      })

    return () => {
      stopRelayRecorder()
      if (oppSpeakTimeoutRef.current) {
        window.clearTimeout(oppSpeakTimeoutRef.current)
      }
      try {
        pc.close()
      } catch {
        // ignore
      }
      pcRef.current = null
      senderRef.current = null
      p2pConnectedRef.current = false
      void sb.removeChannel(channel)
      channelRef.current = null
    }
  }, [
    enabled,
    flushCandidates,
    myRole,
    playNextIncomingChunk,
    roomId,
    sendSignal,
    startRelayRecorder,
    stopRelayRecorder,
  ])

  // Komponent bağlananda mikrofonu tam söndür
  useEffect(() => {
    return () => {
      stopRelayRecorder()
      if (meterIntervalRef.current) {
        window.clearInterval(meterIntervalRef.current)
      }
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) {
          t.stop()
        }
        localStreamRef.current = null
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {})
      }
    }
  }, [stopRelayRecorder])

  // Tək düymə: Bir dəfə bas -> Mikrofon açılır və səs gedir; yenidən bas -> Bağlanır
  const toggleMic = useCallback(async () => {
    if (!enabled || !myRole) return
    setVoiceError(null)
    unlockPlayback()

    // Açıqdırsa -> dərhal bağla
    if (isMicOnRef.current) {
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          track.enabled = false
        }
      }
      isMicOnRef.current = false
      setIsMicOn(false)
      setIsSpeaking(false)
      stopRelayRecorder()
      sendSignal({ type: 'voice-presence', sender: myRole, isMicOn: false })
      return
    }

    // Bağlıdırsa -> aç və dərhal ötür
    try {
      let stream = localStreamRef.current
      if (!stream || stream.getAudioTracks().every((t) => t.readyState === 'ended')) {
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        ) {
          setVoiceError('Brauzer mikrofonu dəstəkləmir.')
          return
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        localStreamRef.current = stream
        startLocalMeter(stream)

        const audioTrack = stream.getAudioTracks()[0]
        if (audioTrack && senderRef.current) {
          await senderRef.current.replaceTrack(audioTrack)
        }
      }

      for (const track of stream.getAudioTracks()) {
        track.enabled = true
      }

      isMicOnRef.current = true
      setIsMicOn(true)
      sendSignal({ type: 'voice-presence', sender: myRole, isMicOn: true })

      // Əgər P2P 3.5 saniyəyə qoşulmazsa (məs. 4G+ CGNAT), avtomatik Realtime relay-i işə sal
      if (!p2pConnectedRef.current) {
        if (fallbackTimerRef.current) {
          window.clearTimeout(fallbackTimerRef.current)
        }
        fallbackTimerRef.current = window.setTimeout(() => {
          if (isMicOnRef.current && !p2pConnectedRef.current) {
            startRelayRecorder()
          }
        }, 3500)
      }
    } catch {
      setVoiceError('Mikrofon icazəsi verilmədi.')
    }
  }, [
    enabled,
    myRole,
    sendSignal,
    startLocalMeter,
    startRelayRecorder,
    stopRelayRecorder,
    unlockPlayback,
  ])

  return {
    remoteAudioRef,
    isMicOn,
    isSpeaking,
    isOppMicOn,
    isOppSpeaking,
    voiceError,
    toggleMic,
  }
}
