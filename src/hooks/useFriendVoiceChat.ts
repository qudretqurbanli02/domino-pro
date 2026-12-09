import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface UseFriendVoiceChatOptions {
  roomId: string
  myRole: 'host' | 'guest'
  enabled: boolean
}

type VoiceSignalPayload =
  | { type: 'voice-hello'; sender: 'host' | 'guest' }
  | { type: 'voice-ready'; sender: 'host' | 'guest' }
  | { type: 'voice-left'; sender: 'host' | 'guest' }
  | { type: 'voice-offer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit }
  | { type: 'voice-answer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit }
  | { type: 'voice-ice'; sender: 'host' | 'guest'; candidate: RTCIceCandidateInit }

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

export function useFriendVoiceChat({
  roomId,
  myRole,
  enabled,
}: UseFriendVoiceChatOptions) {
  const [voiceJoined, setVoiceJoined] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [isOppMuted, setIsOppMuted] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isOppSpeaking, setIsOppSpeaking] = useState(false)
  const [oppVoiceReady, setOppVoiceReady] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const voiceJoinedRef = useRef(false)
  const isOppMutedRef = useRef(false)
  const audioCtxRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    voiceJoinedRef.current = voiceJoined
  }, [voiceJoined])

  useEffect(() => {
    isOppMutedRef.current = isOppMuted
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = isOppMuted
    }
  }, [isOppMuted])

  const closePeerConnection = useCallback(() => {
    pendingCandidatesRef.current = []
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null
        pcRef.current.ontrack = null
        pcRef.current.onconnectionstatechange = null
        pcRef.current.close()
      } catch {
        // ignore close errors
      }
      pcRef.current = null
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null
    }
    setIsOppSpeaking(false)
    setIsConnecting(false)
  }, [])

  const sendSignal = useCallback((payload: VoiceSignalPayload) => {
    const ch = channelRef.current
    if (!ch) return
    void ch.send({
      type: 'broadcast',
      event: 'voice_signal',
      payload,
    })
  }, [])

  const startSpeakingMeter = useCallback(
    (stream: MediaStream, target: 'local' | 'remote') => {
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

        const id = window.setInterval(() => {
          if (!voiceJoinedRef.current) {
            window.clearInterval(id)
            return
          }
          analyser.getByteFrequencyData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i]
          const avg = sum / data.length
          if (target === 'local') {
            const track = localStreamRef.current?.getAudioTracks()[0]
            setIsSpeaking(Boolean(track?.enabled) && avg > 16)
          } else {
            setIsOppSpeaking(!isOppMutedRef.current && avg > 16)
          }
        }, 140)
      } catch {
        // Ignore audio meter errors on restricted browsers
      }
    },
    [],
  )

  const createPeerConnection = useCallback(() => {
    closePeerConnection()
    const pc = new RTCPeerConnection(RTC_CONFIG)
    pcRef.current = pc

    const localStream = localStreamRef.current
    if (localStream) {
      for (const track of localStream.getTracks()) {
        pc.addTrack(track, localStream)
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
      const [remoteStream] = event.streams
      if (!remoteStream) return
      if (!remoteAudioRef.current) {
        const audio = document.createElement('audio')
        audio.autoplay = true
        audio.setAttribute('playsinline', 'true')
        remoteAudioRef.current = audio
      }
      remoteAudioRef.current.srcObject = remoteStream
      remoteAudioRef.current.muted = isOppMutedRef.current
      void remoteAudioRef.current.play().catch(() => {})
      startSpeakingMeter(remoteStream, 'remote')
      setIsConnecting(false)
    }

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === 'connected') {
        setIsConnecting(false)
        setVoiceError(null)
      } else if (state === 'failed' || state === 'disconnected') {
        setIsConnecting(false)
      }
    }

    return pc
  }, [closePeerConnection, myRole, sendSignal, startSpeakingMeter])

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingCandidatesRef.current]
    pendingCandidatesRef.current = []
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c))
      } catch {
        // ignore stale candidate
      }
    }
  }, [])

  const initiateOffer = useCallback(async () => {
    if (!voiceJoinedRef.current || !localStreamRef.current) return
    try {
      setIsConnecting(true)
      const pc = createPeerConnection()
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      sendSignal({
        type: 'voice-offer',
        sender: myRole,
        sdp: offer,
      })
    } catch {
      setIsConnecting(false)
      setVoiceError('Səs bağlantısı qurula bilmədi.')
    }
  }, [createPeerConnection, myRole, sendSignal])

  useEffect(() => {
    const sb = supabase
    if (!enabled || !roomId || !sb) return

    const channel = sb.channel(`voice-room-${roomId}`, {
      config: { broadcast: { self: false } },
    })
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'voice_signal' }, async ({ payload }) => {
        const msg = payload as VoiceSignalPayload | undefined
        if (!msg || msg.sender === myRole) return

        if (msg.type === 'voice-hello') {
          if (voiceJoinedRef.current) {
            sendSignal({ type: 'voice-ready', sender: myRole })
          }
          return
        }

        if (msg.type === 'voice-ready') {
          setOppVoiceReady(true)
          if (voiceJoinedRef.current) {
            if (myRole === 'host') {
              await initiateOffer()
            } else {
              sendSignal({ type: 'voice-ready', sender: myRole })
            }
          }
          return
        }

        if (msg.type === 'voice-left') {
          setOppVoiceReady(false)
          closePeerConnection()
          return
        }

        if (!voiceJoinedRef.current) return

        if (msg.type === 'voice-offer') {
          try {
            setIsConnecting(true)
            const pc = createPeerConnection()
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
            await flushPendingCandidates(pc)
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            sendSignal({
              type: 'voice-answer',
              sender: myRole,
              sdp: answer,
            })
          } catch {
            setIsConnecting(false)
          }
          return
        }

        if (msg.type === 'voice-answer') {
          const pc = pcRef.current
          if (!pc) return
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
            await flushPendingCandidates(pc)
          } catch {
            // ignore duplicate answer
          }
          return
        }

        if (msg.type === 'voice-ice') {
          const pc = pcRef.current
          if (!pc || !pc.remoteDescription) {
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
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          sendSignal({ type: 'voice-hello', sender: myRole })
          if (voiceJoinedRef.current) {
            sendSignal({ type: 'voice-ready', sender: myRole })
          }
        }
      })

    return () => {
      void sb.removeChannel(channel)
      channelRef.current = null
    }
  }, [
    closePeerConnection,
    createPeerConnection,
    enabled,
    flushPendingCandidates,
    initiateOffer,
    myRole,
    roomId,
    sendSignal,
  ])

  const leaveVoice = useCallback(() => {
    if (voiceJoinedRef.current) {
      sendSignal({ type: 'voice-left', sender: myRole })
    }
    voiceJoinedRef.current = false
    setVoiceJoined(false)
    setIsMuted(false)
    setIsSpeaking(false)
    setIsConnecting(false)
    closePeerConnection()

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop()
      }
      localStreamRef.current = null
    }
  }, [closePeerConnection, myRole, sendSignal])

  useEffect(() => {
    return () => {
      leaveVoice()
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {})
      }
    }
  }, [leaveVoice])

  const joinVoice = useCallback(async () => {
    if (!enabled) return
    setVoiceError(null)
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setVoiceError('Bu brauzer mikrofonu dəstəkləmir.')
      return
    }

    try {
      setIsConnecting(true)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      localStreamRef.current = stream
      voiceJoinedRef.current = true
      setVoiceJoined(true)
      setIsMuted(false)
      startSpeakingMeter(stream, 'local')

      if (!remoteAudioRef.current) {
        const audio = document.createElement('audio')
        audio.autoplay = true
        audio.setAttribute('playsinline', 'true')
        remoteAudioRef.current = audio
      }

      sendSignal({ type: 'voice-ready', sender: myRole })
      if (!oppVoiceReady) {
        setIsConnecting(false)
      }
    } catch {
      setIsConnecting(false)
      setVoiceError('Mikrofon icazəsi verilmədi.')
    }
  }, [enabled, myRole, oppVoiceReady, sendSignal, startSpeakingMeter])

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream) return
    const nextMuted = !isMuted
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted
    }
    setIsMuted(nextMuted)
    if (nextMuted) setIsSpeaking(false)
  }, [isMuted])

  const toggleOppMute = useCallback(() => {
    setIsOppMuted((prev) => !prev)
  }, [])

  return {
    voiceJoined,
    isMuted,
    isOppMuted,
    isSpeaking,
    isOppSpeaking,
    oppVoiceReady,
    isConnecting,
    voiceError,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleOppMute,
  }
}
