import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, X } from 'lucide-react';
import type { StylistContext } from '../types';
import { base64Pcm16ToFloat32, float32ToPcm16Base64 } from '../utils/pcmAudio';

interface LiveStylistDrawerProps {
  isOpen: boolean;
  initialTopic?: string;
  context: StylistContext;
  onClose: () => void;
}

interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'stylist';
  text: string;
}

type ConnectionState = 'connecting' | 'ready' | 'error' | 'closed';

const QUICK_PROMPTS = [
  'Outfit mana yang paling rapi buat hari ini?',
  'Kalau tiba-tiba hujan, enaknya pakai yang mana?',
  'Kasih tips biar warna kulitku kelihatan cerah.',
];

export function LiveStylistDrawer({
  isOpen,
  initialTopic,
  context,
  onClose,
}: LiveStylistDrawerProps) {
  const [status, setStatus] = useState<ConnectionState>('connecting');
  const [statusMessage, setStatusMessage] = useState('Menghubungkan ke stylist suara...');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [textDraft, setTextDraft] = useState('');

  // Mutable refs for real-time audio & WS callbacks to prevent stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);
  const contextRef = useRef<StylistContext>(context);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    contextRef.current = context;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          context,
        })
      );
    }
  }, [context]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const stopAllPlayback = () => {
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsSpeaking(false);
  };

  const appendTranscript = (speaker: 'user' | 'stylist', chunkText: string) => {
    if (!chunkText.trim()) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${last.text.endsWith(' ') || chunkText.startsWith(' ') ? '' : ' '}${chunkText}`.trim() },
        ];
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, speaker, text: chunkText.trim() }];
    });
  };

  const cleanupSession = () => {
    stopAllPlayback();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      cleanupSession();
      return;
    }

    let cancelled = false;
    setStatus('connecting');
    setStatusMessage('Menyiapkan mikrofon & stylist suara...');
    setTranscripts([]);
    setIsMuted(false);
    isMutedRef.current = false;

    const startLiveSession = async () => {
      try {
        // 1. Setup 16kHz input and 24kHz output AudioContexts
        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        if (inputCtx.state === 'suspended') await inputCtx.resume();
        if (outputCtx.state === 'suspended') await outputCtx.resume();

        // 2. Request microphone permission
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // 3. Connect WebSocket to /live
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) return;
          ws.send(
            JSON.stringify({
              type: 'init',
              context: contextRef.current,
            })
          );
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          const msg = JSON.parse(event.data) as {
            type?: string;
            audio?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'ready') {
            setStatus('ready');
            setStatusMessage('Terhubung · Silakan bicara langsung');
            if (initialTopic) {
              const promptText = `Tolong bahas outfit "${initialTopic}" dong, Kak.`;
              appendTranscript('user', promptText);
              ws.send(JSON.stringify({ type: 'text', text: promptText }));
            }
            return;
          }

          if (msg.type === 'audio' && msg.audio && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const float32 = base64Pcm16ToFloat32(msg.audio);
            const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
            audioBuffer.getChannelData(0).set(float32);

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);

            const now = ctx.currentTime;
            const startAt = Math.max(now, nextStartTimeRef.current);
            source.start(startAt);
            nextStartTimeRef.current = startAt + audioBuffer.duration;

            activeSourcesRef.current.add(source);
            setIsSpeaking(true);

            source.onended = () => {
              activeSourcesRef.current.delete(source);
              if (activeSourcesRef.current.size === 0) {
                setIsSpeaking(false);
              }
            };
            return;
          }

          if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('user', msg.text);
            return;
          }

          if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('stylist', msg.text);
            return;
          }

          if (msg.type === 'interrupted') {
            stopAllPlayback();
            return;
          }

          if (msg.type === 'error') {
            setStatus('error');
            setStatusMessage(msg.message || 'Koneksi suara terputus.');
            return;
          }

          if (msg.type === 'closed') {
            setStatus('closed');
            setStatusMessage('Sesi suara selesai.');
          }
        };

        ws.onerror = () => {
          if (cancelled) return;
          setStatus('error');
          setStatusMessage('Gagal terhubung ke layanan suara.');
        };

        ws.onclose = () => {
          if (cancelled) return;
          setStatus((prev) => (prev === 'error' ? 'error' : 'closed'));
        };

        // 4. Pipe mic PCM 16kHz frames to WebSocket
        const sourceNode = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        // Connect through silent GainNode so processor runs without local mic feedback
        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;

        sourceNode.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);

        processor.onaudioprocess = (e) => {
          if (cancelled || isMutedRef.current) {
            setMicLevel(0);
            return;
          }
          const samples = e.inputBuffer.getChannelData(0);

          let sum = 0;
          for (let i = 0; i < samples.length; i++) {
            sum += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sum / samples.length);
          setMicLevel(Math.min(1, rms * 6));

          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            const base64 = float32ToPcm16Base64(samples);
            wsRef.current.send(JSON.stringify({ audio: base64 }));
          }
        };
      } catch (err) {
        if (cancelled) return;
        console.error('Microphone / Live setup error:', err);
        setStatus('error');
        setStatusMessage(
          'Izin mikrofon diperlukan untuk mengobrol langsung dengan stylist. Aktifkan izin mikrofon di browser lalu coba lagi.'
        );
      }
    };

    startLiveSession();

    return () => {
      cancelled = true;
      cleanupSession();
    };
  }, [isOpen, initialTopic]);

  if (!isOpen) return null;

  const sendTextPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    appendTranscript('user', clean);
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    setTextDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/45 backdrop-blur-xs p-0 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-stylist-title"
    >
      <div className="w-full lg:max-w-lg bg-white rounded-t-3xl lg:rounded-3xl border border-black/10 shadow-2xl flex flex-col max-h-[88vh] overflow-hidden">
        {/* Drag handle affordance on mobile */}
        <div className="lg:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-black/15" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-black/8 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="live-stylist-title" className="font-display text-lg font-semibold text-[#151514] truncate">
              Ngobrol dengan Kak Padu
            </h2>
            <p className="text-xs text-[#5C5C57] truncate mt-0.5">{statusMessage}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup percakapan suara"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C5C57] hover:text-[#151514] hover:bg-[#F2F2EF] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Audio Activity & Transcript Feed */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Voice Activity Visualizer */}
          <div className="rounded-2xl bg-[#F7F7F5] border border-black/8 px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  isSpeaking
                    ? 'bg-[#1E40AF] text-white'
                    : status === 'ready' && !isMuted
                      ? 'bg-[#151514] text-white'
                      : 'bg-[#E5E5E0] text-[#5C5C57]'
                }`}
              >
                {isSpeaking ? (
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                ) : isMuted ? (
                  <MicOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Mic className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#151514]">
                  {isSpeaking
                    ? 'Kak Padu sedang menjawab...'
                    : isMuted
                      ? 'Mikrofon dibisukan'
                      : status === 'ready'
                        ? 'Mendengarkan suaramu...'
                        : 'Menyiapkan koneksi...'}
                </p>
                <p className="text-xs text-[#5C5C57] truncate">
                  Acara: {context.acara}
                  {context.items.length > 0 ? ` · ${context.items.length} item lemari aktif` : ''}
                </p>
              </div>
            </div>

            {/* Audio Level Bars */}
            <div className="flex items-end gap-1 h-6 shrink-0" aria-hidden="true">
              {[0.35, 0.7, 1, 0.6].map((factor, idx) => {
                const activeLevel = isSpeaking ? 0.85 : micLevel;
                const scale = Math.max(0.2, Math.min(1, activeLevel * factor + 0.15));
                return (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-transform duration-100 ${
                      isSpeaking ? 'bg-[#1E40AF]' : 'bg-[#151514]'
                    }`}
                    style={{
                      height: '24px',
                      transform: `scaleY(${scale})`,
                      transformOrigin: 'bottom',
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Conversation Starters */}
          {transcripts.length === 0 && status === 'ready' && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5C5C57]">
                Langsung bicara atau ketuk salah satu topik:
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendTextPrompt(prompt)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-black/10 bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#151514] text-left transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Transcripts */}
          <div className="space-y-3">
            {transcripts.map((entry) => (
              <div
                key={entry.id}
                className={`flex flex-col ${entry.speaker === 'user' ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] font-medium text-[#5C5C57] mb-1">
                  {entry.speaker === 'user' ? 'Kamu' : 'Kak Padu'}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    entry.speaker === 'user'
                      ? 'bg-[#151514] text-white'
                      : 'bg-[#F4F4F1] text-[#151514]'
                  }`}
                >
                  {entry.text}
                </div>
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="px-5 sm:px-6 py-4 border-t border-black/8 bg-white pb-safe space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTextPrompt(textDraft);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              disabled={status !== 'ready'}
              placeholder="Atau ketik pertanyaan singkat..."
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-black/12 bg-[#F7F7F5] text-sm text-[#151514] placeholder:text-[#5C5C57]/70 focus:outline-2 focus:outline-[#1E40AF] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={status !== 'ready' || !textDraft.trim()}
              aria-label="Kirim pesan teks ke stylist"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#151514] text-white flex items-center justify-center disabled:opacity-40 hover:bg-black/85 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              disabled={status !== 'ready'}
              className={`flex-1 min-h-[48px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                isMuted
                  ? 'bg-[#EAEAE5] text-[#151514]'
                  : 'bg-[#1E40AF] text-white hover:bg-[#1E3A8A]'
              }`}
            >
              {isMuted ? (
                <>
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                  <span>Nyalakan Mic</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Bisukan Mic</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-xl border border-black/12 text-sm font-semibold text-[#151514] hover:bg-[#F7F7F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
