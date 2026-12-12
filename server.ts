import 'dotenv/config';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import type { DetectedItem, MixMatchResponse, OutfitRecommendation, StylistContext } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface IncomingPhoto {
  index: number;
  base64: string;
  mimeType: string;
}

interface MixMatchRequestBody {
  photos?: IncomingPhoto[];
  acara?: string;
  preferensi?: string;
}

function buildLiveStylistInstruction(context?: Partial<StylistContext>): string {
  const base =
    'Kamu adalah Kak Padu, stylist fashion pribadi yang ramah, santai, dan praktis untuk pelajar & mahasiswa Indonesia. ' +
    'Jawab selalu dalam Bahasa Indonesia yang natural, hangat, singkat, dan langsung ke poinnya karena ini percakapan suara real-time. ' +
    'Pertimbangkan harmoni warna, kontras, proporsi, cuaca tropis Indonesia, dan kecocokan acara. ' +
    'Jangan mengarang baju yang tidak ada di daftar lemari pengguna jika daftar lemari tersedia.';

  if (!context) return base;

  const lines: string[] = [base];
  if (context.acara) {
    lines.push(`Acara yang dipilih pengguna saat ini: ${context.acara}.`);
  }
  if (context.preferensi && context.preferensi.trim()) {
    lines.push(`Preferensi tambahan pengguna: "${context.preferensi.trim()}".`);
  }
  if (Array.isArray(context.items) && context.items.length > 0) {
    const itemDesc = context.items
      .map((item) => `#${item.index}: ${item.jenis} (${item.warna}, gaya ${item.gaya})`)
      .join('; ');
    lines.push(`Daftar item baju di lemari pengguna: ${itemDesc}.`);
  }
  if (Array.isArray(context.outfits) && context.outfits.length > 0) {
    const outfitDesc = context.outfits
      .map(
        (outfit, idx) =>
          `Outfit ${idx + 1} "${outfit.nama}" memakai item [${outfit.item_indexes.map((i) => `#${i}`).join(', ')}] — ${outfit.alasan}`
      )
      .join(' | ');
    lines.push(`Rekomendasi outfit yang baru dibuat: ${outfitDesc}.`);
  }
  return lines.join('\n');
}

function extractErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('api key')) {
    return {
      status: 403,
      message: 'API key Gemini belum aktif atau tidak valid. Periksa pengaturannya di panel Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Kuota permintaan sedang penuh. Coba tunggu sebentar lalu ulangi lagi ya.',
    };
  }
  return {
    status: 500,
    message: 'Maaf, stylist sedang mengalami kendala sebentar. Coba tekan tombol lagi ya!',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // In-memory only: never writes uploaded photos to disk or persistent storage
  app.post('/api/mix-match', async (req, res) => {
    try {
      const body = req.body as MixMatchRequestBody;
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const acara = typeof body.acara === 'string' && body.acara.trim() ? body.acara.trim() : 'Santai';
      const preferensi = typeof body.preferensi === 'string' ? body.preferensi.trim() : '';

      if (photos.length < 2) {
        return res.status(400).json({
          isValidClothing: false,
          friendlyMessage: 'Minimal unggah 2 foto pakaian ya, supaya bisa dipadupadankan menjadi outfit!',
          items: [],
          outfits: [],
        } satisfies MixMatchResponse);
      }

      if (photos.length > 10) {
        return res.status(400).json({
          isValidClothing: false,
          friendlyMessage: 'Maksimal 10 foto dalam sekali padu padan ya agar hasilnya tetap fokus dan rapi.',
          items: [],
          outfits: [],
        } satisfies MixMatchResponse);
      }

      const validIndexSet = new Set<number>();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      const validIndexesList = photos.map((p, idx) => {
        const indexNum = typeof p.index === 'number' && Number.isFinite(p.index) ? p.index : idx + 1;
        validIndexSet.add(indexNum);
        return indexNum;
      });

      const instructionLines = [
        `Acara tujuan: ${acara}.`,
        preferensi ? `Preferensi / catatan pengguna: ${preferensi}.` : 'Preferensi tambahan: tidak ada catatan khusus.',
        `Daftar index foto yang tersedia: [${validIndexesList.join(', ')}].`,
        'Analisis semua foto bernomor berikut. Identifikasi jenis, warna, dan gaya tiap item pakaian yang terlihat.',
        'Jika kurang dari 2 foto yang berisi pakaian/alas kaki/luaran/aksesoris outfit yang valid, set isValidClothing = false dan tulis friendlyMessage yang ramah.',
        'Jika valid (>= 2 item pakaian), buat tepat 3 outfit berbeda yang paling cocok dengan acara dan preferensi. Hanya gunakan index dari daftar di atas, jangan pernah mengarang baju di luar foto.',
      ];

      parts.push({ text: instructionLines.join('\n') });

      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        const indexNum = typeof photo.index === 'number' && Number.isFinite(photo.index) ? photo.index : i + 1;
        const cleanBase64 = (photo.base64 || '').replace(/^data:image\/\w+;base64,/, '');
        if (!cleanBase64) continue;

        parts.push({ text: `Foto #${indexNum}:` });
        parts.push({
          inlineData: {
            mimeType: photo.mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction:
            'Kamu stylist yang ramah dan praktis untuk pelajar Indonesia. ' +
            'Pertimbangkan harmoni warna, kontras, proporsi atasan-bawahan-luaran, dan kecocokan acara. ' +
            'Jawab dalam Bahasa Indonesia. ' +
            'Buat 3 outfit yang berbeda dan realistis. Hanya boleh memakai index yang ada di foto yang dikirim. ' +
            'Jangan pernah mengarang baju yang tidak ada di foto. ' +
            'Jika foto bukan pakaian atau jumlah item pakaian valid kurang dari 2, tandai isValidClothing sebagai false, ' +
            'isi outfits dengan array kosong, dan berikan friendlyMessage yang hangat dan sopan.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isValidClothing: {
                type: Type.BOOLEAN,
                description: 'True jika minimal ada 2 item pakaian/outfit valid yang bisa dipadupadankan, false jika bukan pakaian atau kurang dari 2 item.',
              },
              friendlyMessage: {
                type: Type.STRING,
                description: 'Pesan ramah dalam Bahasa Indonesia jika bukan pakaian atau kurang dari 2 item, atau ringkasan singkat jika valid.',
              },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: { type: Type.INTEGER },
                    jenis: { type: Type.STRING },
                    warna: { type: Type.STRING },
                    gaya: { type: Type.STRING },
                  },
                  required: ['index', 'jenis', 'warna', 'gaya'],
                },
              },
              outfits: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    nama: { type: Type.STRING },
                    item_indexes: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                    },
                    alasan: { type: Type.STRING },
                    tips: { type: Type.STRING },
                  },
                  required: ['nama', 'item_indexes', 'alasan', 'tips'],
                },
              },
            },
            required: ['isValidClothing', 'friendlyMessage', 'items', 'outfits'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Partial<MixMatchResponse>;

      const safeItems: DetectedItem[] = Array.isArray(parsed.items)
        ? parsed.items.filter(
            (item): item is DetectedItem =>
              Boolean(item) &&
              typeof item.index === 'number' &&
              validIndexSet.has(item.index) &&
              typeof item.jenis === 'string' &&
              typeof item.warna === 'string' &&
              typeof item.gaya === 'string'
          )
        : [];

      const safeOutfits: OutfitRecommendation[] = Array.isArray(parsed.outfits)
        ? parsed.outfits
            .map((outfit) => {
              const filteredIndexes = Array.isArray(outfit.item_indexes)
                ? Array.from(
                    new Set(
                      outfit.item_indexes.filter(
                        (idx): idx is number => typeof idx === 'number' && validIndexSet.has(idx)
                      )
                    )
                  )
                : [];
              return {
                nama: typeof outfit.nama === 'string' ? outfit.nama : 'Outfit Pilihan',
                item_indexes: filteredIndexes,
                alasan: typeof outfit.alasan === 'string' ? outfit.alasan : '',
                tips: typeof outfit.tips === 'string' ? outfit.tips : '',
              };
            })
            .filter((outfit) => outfit.item_indexes.length > 0)
            .slice(0, 3)
        : [];

      const isValid =
        parsed.isValidClothing !== false && safeItems.length >= 2 && safeOutfits.length > 0;

      if (!isValid) {
        return res.json({
          isValidClothing: false,
          friendlyMessage:
            parsed.friendlyMessage && parsed.friendlyMessage.trim()
              ? parsed.friendlyMessage
              : 'Sepertinya foto yang diunggah belum cukup memuat item pakaian yang bisa dipadupadankan (minimal 2 item baju/celana/luaran ya). Coba unggah foto pakaian yang lebih jelas!',
          items: safeItems,
          outfits: [],
        } satisfies MixMatchResponse);
      }

      return res.json({
        isValidClothing: true,
        friendlyMessage: parsed.friendlyMessage || '',
        items: safeItems,
        outfits: safeOutfits,
      } satisfies MixMatchResponse);
    } catch (err) {
      console.error('Error in /api/mix-match:', err);
      const { status, message } = extractErrorStatusAndMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for Gemini Live API (gemini-4-live)
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isConnecting = false;
    let closed = false;

    const connectToLive = async (context?: Partial<StylistContext>) => {
      if (liveSession || isConnecting || closed) return;
      isConnecting = true;

      try {
        const session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: 'Kore',
                },
              },
            },
            systemInstruction: buildLiveStylistInstruction(context),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;

              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  })
                );
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'audio',
                      audio: part.inlineData.data,
                    })
                  );
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted' }));
              }
              if (content?.turnComplete) {
                clientWs.send(JSON.stringify({ type: 'turnComplete' }));
              }
            },
            onerror: (error: unknown) => {
              console.error('Gemini Live session error:', error);
              if (clientWs.readyState === WebSocket.OPEN) {
                const { message } = extractErrorStatusAndMessage(error);
                clientWs.send(JSON.stringify({ type: 'error', message }));
              }
            },
            onclose: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: 'closed' }));
              }
            },
          },
        });

        if (closed) {
          session.close();
          return;
        }

        liveSession = session;
        isConnecting = false;

        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ type: 'ready' }));
        }
      } catch (err) {
        isConnecting = false;
        console.error('Failed to connect Gemini Live:', err);
        if (clientWs.readyState === WebSocket.OPEN) {
          const { message } = extractErrorStatusAndMessage(err);
          clientWs.send(JSON.stringify({ type: 'error', message }));
        }
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
          context?: Partial<StylistContext>;
        };

        if (msg.type === 'init') {
          await connectToLive(msg.context);
          return;
        }

        if (msg.type === 'context_update' && liveSession && msg.context) {
          liveSession.sendContextUpdate({
            systemInstruction: buildLiveStylistInstruction(msg.context),
          });
          return;
        }

        if (msg.type === 'text' && msg.text && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.text });
          return;
        }

        if (msg.audio) {
          if (!liveSession && !isConnecting) {
            await connectToLive();
          }
          if (liveSession) {
            liveSession.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          }
        }
      } catch (err) {
        console.error('Live WS message handling error:', err);
      }
    });

    clientWs.on('close', () => {
      closed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Padu Padan server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
