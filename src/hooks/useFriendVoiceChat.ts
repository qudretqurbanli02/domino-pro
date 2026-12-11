import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db, isFirebaseConfigured } from '../lib/firebase'

interface UseFriendVoiceChatOptions {
  roomId: string
  myRole: 'host' | 'guest' | null
  myUserId?: string
  participantIds?: string[]
  enabled: boolean
}

type VoiceSignalPayload =
  | { type: 'voice-presence'; sender: 'host' | 'guest'; isMicOn: boolean; targetUid?: string }
  | { type: 'voice-offer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit; targetUid: string }
  | { type: 'voice-answer'; sender: 'host' | 'guest'; sdp: RTCSessionDescriptionInit; targetUid: string }
  | { type: 'voice-ice'; sender: 'host' | 'guest'; candidate: RTCIceCandidateInit; targetUid: string }
  | { type: 'voice-chunk'; sender: 'host' | 'guest'; mime: string; data: string }

interface PeerSession {
  peerUid: string
  pc: RTCPeerConnection
  sender: RTCRtpSender | null
  polite: boolean
  makingOffer: boolean
  ignoreOffer: boolean
  pendingCandidates: RTCIceCandidateInit[]
  connected: boolean
  audioEl: HTMLAudioElement | null
}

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
  myUserId,
  participantIds,
  enabled,
}: UseFriendVoiceChatOptions) {
  const [isMicOn, setIsMicOn] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isOppMicOn, setIsOppMicOn] = useState(false)
  const [isOppSpeaking, setIsOppSpeaking] = useState(false)
  const [micOnPeerIds, setMicOnPeerIds] = useState<Record<string, boolean>>({})
  const [speakingPeerIds, setSpeakingPeerIds] = useState<Record<string, boolean>>({})
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const activeRoomIdRef = useRef<string>('')
  const peersRef = useRef<Map<string, PeerSession>>(new Map())
  const oppMicMapRef = useRef<Map<string, boolean>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)

  const isMicOnRef = useRef(false)
  const isSpeakingRef = useRef(false)
  const lastSpokeAtRef = useRef(0)
  const processedSignalsRef = useRef<Set<string>>(new Set())

  const audioCtxRef = useRef<AudioContext | null>(null)
  const meterIntervalRef = useRef<number | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const fallbackTimerRef = useRef<number | null>(null)
  const oppSpeakTimeoutRef = useRef<number | null>(null)
  const peerSpeakTimersRef = useRef<Map<string, number>>(new Map())
  const chunkQueueRef = useRef<Array<{ data: string; mime: string }>>([])
  const playingChunkRef = useRef(false)

  const participantKey = useMemo(
    () =>
      Array.from(new Set((participantIds ?? []).filter(Boolean)))
        .sort()
        .join(','),
    [participantIds],
  )

  useEffect(() => {
    isMicOnRef.current = isMicOn
  }, [isMicOn])

  const allPeersConnected = useCallback(() => {
    if (peersRef.current.size === 0) return false
    for (const session of peersRef.current.values()) {
      if (!session.connected) return false
    }
    return true
  }, [])

  const unlockPlayback = useCallback(() => {
    try {
      const el = remoteAudioRef.current
      if (el && el.paused && el.srcObject) {
        void el.play().catch(() => {})
      }
      for (const session of peersRef.current.values()) {
        if (session.audioEl && session.audioEl.paused && session.audioEl.srcObject) {
          void session.audioEl.play().catch(() => {})
        }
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

  useEffect(() => {
    if (!enabled) return
    const onGesture = () => unlockPlayback()
    window.addEventListener('pointerdown', onGesture, { passive: true })
    return () => window.removeEventListener('pointerdown', onGesture)
  }, [enabled, unlockPlayback])

  const sendSignal = useCallback((payload: VoiceSignalPayload) => {
    const rid = activeRoomIdRef.current
    const uid = auth.currentUser?.uid
    if (!isFirebaseConfigured || !rid || !uid) return

    const body: Record<string, unknown> = {
      sender_uid: uid,
      sender_role: payload.sender,
      type: payload.type,
      created_at: serverTimestamp(),
    }

    if ('targetUid' in payload && payload.targetUid) {
      body.target_uid = payload.targetUid
    }

    if (payload.type === 'voice-presence') {
      body.isMicOn = payload.isMicOn
    } else if (payload.type === 'voice-offer' || payload.type === 'voice-answer') {
      body.sdp = {
        type: payload.sdp.type,
        sdp: payload.sdp.sdp ?? '',
      }
    } else if (payload.type === 'voice-ice') {
      body.candidate = {
        candidate: payload.candidate.candidate ?? '',
        sdpMid: payload.candidate.sdpMid ?? null,
        sdpMLineIndex: payload.candidate.sdpMLineIndex ?? null,
      }
    } else if (payload.type === 'voice-chunk') {
      if (payload.data.length > 65000) return
      body.mime = payload.mime.slice(0, 64)
      body.data = payload.data
    }

    void addDoc(collection(db, 'game_rooms', rid, 'voice_signals'), body).catch(() => {
      // ignore transient signaling write errors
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
    if (peersRef.current.size === 0 || allPeersConnected()) return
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
            audioBitsPerSecond: 14000,
          })
        : new MediaRecorder(localStreamRef.current)

      rec.ondataavailable = async (ev) => {
        if (
          !ev.data ||
          ev.data.size < 160 ||
          !isMicOnRef.current ||
          allPeersConnected() ||
          !myRole
        ) {
          return
        }
        // Skip silent intervals to preserve Firestore write quota
        const recentlySpoke =
          isSpeakingRef.current || Date.now() - lastSpokeAtRef.current < 1100
        if (!recentlySpoke) return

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

      rec.start(1100)
      recorderRef.current = rec
    } catch {
      // MediaRecorder unsupported
    }
  }, [allPeersConnected, myRole, sendSignal])

  const playNextIncomingChunkRef = useRef<() => void>(() => {})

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
        playNextIncomingChunkRef.current()
      }
      audio.onerror = () => {
        URL.revokeObjectURL(url)
        playingChunkRef.current = false
        playNextIncomingChunkRef.current()
      }
      void audio.play().catch(() => {
        URL.revokeObjectURL(url)
        playingChunkRef.current = false
        playNextIncomingChunkRef.current()
      })
    } catch {
      playingChunkRef.current = false
      playNextIncomingChunkRef.current()
    }
  }, [])

  useEffect(() => {
    playNextIncomingChunkRef.current = playNextIncomingChunk
  }, [playNextIncomingChunk])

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
        if (active) {
          lastSpokeAtRef.current = Date.now()
        }
        if (active !== isSpeakingRef.current) {
          isSpeakingRef.current = active
          setIsSpeaking(active)
        }
      }, 150)
    } catch {
      // ignore audio meter errors
    }
  }, [])

  const flushCandidates = useCallback(async (session: PeerSession) => {
    const queued = [...session.pendingCandidates]
    session.pendingCandidates = []
    for (const c of queued) {
      try {
        await session.pc.addIceCandidate(new RTCIceCandidate(c))
      } catch {
        // ignore stale ICE
      }
    }
  }, [])

  useEffect(() => {
    const uid = myUserId || auth.currentUser?.uid
    if (!enabled || !roomId || !myRole || !isFirebaseConfigured || !uid) return

    activeRoomIdRef.current = roomId
    processedSignalsRef.current.clear()
    oppMicMapRef.current.clear()

    const currentPeers = peersRef.current

    const createPeerSession = (peerUid: string): PeerSession => {
      const existing = currentPeers.get(peerUid)
      if (existing) return existing

      const polite = uid < peerUid
      const pc = new RTCPeerConnection(RTC_CONFIG)
      const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' })
      const session: PeerSession = {
        peerUid,
        pc,
        sender: transceiver.sender,
        polite,
        makingOffer: false,
        ignoreOffer: false,
        pendingCandidates: [],
        connected: false,
        audioEl: null,
      }

      if (localStreamRef.current) {
        const track = localStreamRef.current.getAudioTracks()[0]
        if (track) {
          void transceiver.sender.replaceTrack(track).catch(() => {})
        }
      }

      pc.onnegotiationneeded = async () => {
        try {
          session.makingOffer = true
          await pc.setLocalDescription()
          if (pc.localDescription) {
            sendSignal({
              type: 'voice-offer',
              sender: myRole,
              targetUid: peerUid,
              sdp: pc.localDescription,
            })
          }
        } catch {
          // ignore negotiation race
        } finally {
          session.makingOffer = false
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({
            type: 'voice-ice',
            sender: myRole,
            targetUid: peerUid,
            candidate: event.candidate.toJSON(),
          })
        }
      }

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track])
        if (typeof Audio !== 'undefined') {
          if (!session.audioEl) {
            session.audioEl = new Audio()
            session.audioEl.autoplay = true
            session.audioEl.setAttribute('playsinline', 'true')
          }
          session.audioEl.srcObject = stream
          void session.audioEl.play().catch(() => {})
        } else if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream
          void remoteAudioRef.current.play().catch(() => {})
        }
      }

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState
        if (st === 'connected') {
          session.connected = true
          if (allPeersConnected()) {
            stopRelayRecorder()
            setVoiceError(null)
          }
        } else if (st === 'failed' || st === 'disconnected') {
          session.connected = false
          if (isMicOnRef.current) {
            startRelayRecorder()
          }
        }
      }

      currentPeers.set(peerUid, session)
      return session
    }

    const remoteIds = participantKey
      .split(',')
      .filter((id) => id && id !== uid)
    for (const remoteId of remoteIds) {
      createPeerSession(remoteId)
    }

    const signalsQuery = query(
      collection(db, 'game_rooms', roomId, 'voice_signals'),
      orderBy('created_at', 'asc'),
      limit(60),
    )

    let initialized = false

    const unsubscribe = onSnapshot(
      signalsQuery,
      async (snapshot) => {
        if (!initialized) {
          initialized = true
          sendSignal({
            type: 'voice-presence',
            sender: myRole,
            isMicOn: isMicOnRef.current,
          })
          for (const [peerUid, session] of currentPeers.entries()) {
            if (uid > peerUid && session.pc.signalingState === 'stable') {
              try {
                session.makingOffer = true
                await session.pc.setLocalDescription()
                if (session.pc.localDescription) {
                  sendSignal({
                    type: 'voice-offer',
                    sender: myRole,
                    targetUid: peerUid,
                    sdp: session.pc.localDescription,
                  })
                }
              } catch {
                // ignore
              } finally {
                session.makingOffer = false
              }
            }
          }
        }

        for (const change of snapshot.docChanges()) {
          if (change.type !== 'added') continue
          const docId = change.doc.id
          if (processedSignalsRef.current.has(docId)) continue
          processedSignalsRef.current.add(docId)

          const raw = change.doc.data() as Record<string, unknown>
          const senderUid = String(raw.sender_uid ?? '')
          const targetUid = raw.target_uid ? String(raw.target_uid) : ''
          if (!senderUid || senderUid === uid) continue
          if (targetUid && targetUid !== uid) continue

          const msgType = String(raw.type ?? '')

          if (msgType === 'voice-presence') {
            const oppMic = Boolean(raw.isMicOn)
            oppMicMapRef.current.set(senderUid, oppMic)
            setMicOnPeerIds((prev) => ({ ...prev, [senderUid]: oppMic }))
            if (!oppMic) {
              setSpeakingPeerIds((prev) => ({ ...prev, [senderUid]: false }))
            }
            const anyOppOn = Array.from(oppMicMapRef.current.values()).some(Boolean)
            setIsOppMicOn(anyOppOn)
            if (!anyOppOn) setIsOppSpeaking(false)
            createPeerSession(senderUid)
          } else if (msgType === 'voice-chunk') {
            const peerSession = currentPeers.get(senderUid)
            if (
              (!peerSession || !peerSession.connected) &&
              typeof raw.data === 'string' &&
              typeof raw.mime === 'string'
            ) {
              oppMicMapRef.current.set(senderUid, true)
              setMicOnPeerIds((prev) => ({ ...prev, [senderUid]: true }))
              setSpeakingPeerIds((prev) => ({ ...prev, [senderUid]: true }))
              setIsOppMicOn(true)
              setIsOppSpeaking(true)
              const prevPeerTimer = peerSpeakTimersRef.current.get(senderUid)
              if (prevPeerTimer) {
                window.clearTimeout(prevPeerTimer)
              }
              const nextPeerTimer = window.setTimeout(() => {
                setSpeakingPeerIds((prev) => ({ ...prev, [senderUid]: false }))
                peerSpeakTimersRef.current.delete(senderUid)
              }, 850)
              peerSpeakTimersRef.current.set(senderUid, nextPeerTimer)
              if (oppSpeakTimeoutRef.current) {
                window.clearTimeout(oppSpeakTimeoutRef.current)
              }
              oppSpeakTimeoutRef.current = window.setTimeout(() => {
                setIsOppSpeaking(false)
              }, 850)

              if (chunkQueueRef.current.length > 6) {
                chunkQueueRef.current.shift()
              }
              chunkQueueRef.current.push({ data: raw.data, mime: raw.mime })
              playNextIncomingChunk()
            }
          } else if (msgType === 'voice-offer' && raw.sdp) {
            const session = createPeerSession(senderUid)
            try {
              const offerCollision =
                session.makingOffer || session.pc.signalingState !== 'stable'
              session.ignoreOffer = !session.polite && offerCollision
              if (!session.ignoreOffer) {
                await session.pc.setRemoteDescription(
                  new RTCSessionDescription(raw.sdp as RTCSessionDescriptionInit),
                )
                await flushCandidates(session)
                await session.pc.setLocalDescription()
                if (session.pc.localDescription) {
                  sendSignal({
                    type: 'voice-answer',
                    sender: myRole,
                    targetUid: senderUid,
                    sdp: session.pc.localDescription,
                  })
                }
              }
            } catch {
              // ignore SDP race
            }
          } else if (msgType === 'voice-answer' && raw.sdp) {
            const session = currentPeers.get(senderUid)
            if (session) {
              try {
                await session.pc.setRemoteDescription(
                  new RTCSessionDescription(raw.sdp as RTCSessionDescriptionInit),
                )
                await flushCandidates(session)
              } catch {
                // ignore duplicate answer
              }
            }
          } else if (msgType === 'voice-ice' && raw.candidate) {
            const session = createPeerSession(senderUid)
            if (!session.ignoreOffer) {
              const cand = raw.candidate as RTCIceCandidateInit
              if (!session.pc.remoteDescription) {
                session.pendingCandidates.push(cand)
              } else {
                try {
                  await session.pc.addIceCandidate(new RTCIceCandidate(cand))
                } catch {
                  // ignore stale ICE
                }
              }
            }
          }

          if (targetUid === uid || currentPeers.size <= 1) {
            void deleteDoc(
              doc(db, 'game_rooms', roomId, 'voice_signals', docId),
            ).catch(() => {})
          }
        }
      },
      (err) => {
        console.warn('Voice signaling snapshot warning:', err)
      },
    )

    return () => {
      activeRoomIdRef.current = ''
      stopRelayRecorder()
      if (oppSpeakTimeoutRef.current) {
        window.clearTimeout(oppSpeakTimeoutRef.current)
      }
      for (const t of peerSpeakTimersRef.current.values()) {
        window.clearTimeout(t)
      }
      peerSpeakTimersRef.current.clear()
      setMicOnPeerIds({})
      setSpeakingPeerIds({})
      for (const session of currentPeers.values()) {
        try {
          session.pc.close()
        } catch {
          // ignore
        }
        if (session.audioEl) {
          session.audioEl.srcObject = null
          session.audioEl = null
        }
      }
      currentPeers.clear()
      unsubscribe()
    }
  }, [
    allPeersConnected,
    enabled,
    flushCandidates,
    myRole,
    myUserId,
    participantKey,
    playNextIncomingChunk,
    roomId,
    sendSignal,
    startRelayRecorder,
    stopRelayRecorder,
  ])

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

  const toggleMic = useCallback(async () => {
    if (!enabled || !myRole) return
    setVoiceError(null)
    unlockPlayback()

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
        if (audioTrack) {
          for (const session of peersRef.current.values()) {
            if (session.sender) {
              await session.sender.replaceTrack(audioTrack).catch(() => {})
            }
          }
        }
      }

      for (const track of stream.getAudioTracks()) {
        track.enabled = true
      }

      isMicOnRef.current = true
      setIsMicOn(true)
      sendSignal({ type: 'voice-presence', sender: myRole, isMicOn: true })

      if (!allPeersConnected() && peersRef.current.size > 0) {
        if (fallbackTimerRef.current) {
          window.clearTimeout(fallbackTimerRef.current)
        }
        fallbackTimerRef.current = window.setTimeout(() => {
          if (isMicOnRef.current && !allPeersConnected() && peersRef.current.size > 0) {
            startRelayRecorder()
          }
        }, 4000)
      }
    } catch {
      setVoiceError('Mikrofon icazəsi verilmədi.')
    }
  }, [
    allPeersConnected,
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
    micOnPeerIds,
    speakingPeerIds,
    voiceError,
    toggleMic,
  }
}
