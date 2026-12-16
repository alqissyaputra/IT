import 'dotenv/config';
import fs from 'fs/promises';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import type { GoogleGenAI, Schema } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '.data');
const SYNC_STORE_PATH = path.join(DATA_DIR, 'app-sync-store.json');

interface PersistedBridgeConfig {
  spreadsheetId: string;
  appsScriptUrl: string;
  linkedAt?: string;
  linkedBy?: string;
}

interface PersistedSyncStore {
  bridgeConfig: PersistedBridgeConfig;
  dbState: Record<string, unknown> | null;
  updatedAt: string | null;
  revision: number;
}

const DEFAULT_SYNC_STORE: PersistedSyncStore = {
  bridgeConfig: {
    spreadsheetId: '1Z3Nc21LTm3H90e8kpmnTcG2uGnzGbfXORMxdlwuGwPs',
    appsScriptUrl: '',
  },
  dbState: null,
  updatedAt: null,
  revision: 0,
};

let syncStoreCache: PersistedSyncStore | null = null;

async function readSyncStore(): Promise<PersistedSyncStore> {
  if (syncStoreCache) return syncStoreCache;
  try {
    const raw = await fs.readFile(SYNC_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedSyncStore>;
    syncStoreCache = {
      bridgeConfig: {
        spreadsheetId:
          typeof parsed.bridgeConfig?.spreadsheetId === 'string' &&
          parsed.bridgeConfig.spreadsheetId.trim()
            ? parsed.bridgeConfig.spreadsheetId.trim()
            : DEFAULT_SYNC_STORE.bridgeConfig.spreadsheetId,
        appsScriptUrl:
          typeof parsed.bridgeConfig?.appsScriptUrl === 'string'
            ? parsed.bridgeConfig.appsScriptUrl.trim()
            : '',
        linkedAt: parsed.bridgeConfig?.linkedAt,
        linkedBy: parsed.bridgeConfig?.linkedBy,
      },
      dbState:
        parsed.dbState && typeof parsed.dbState === 'object' && !Array.isArray(parsed.dbState)
          ? (parsed.dbState as Record<string, unknown>)
          : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      revision: typeof parsed.revision === 'number' ? parsed.revision : 0,
    };
    return syncStoreCache;
  } catch {
    syncStoreCache = { ...DEFAULT_SYNC_STORE, bridgeConfig: { ...DEFAULT_SYNC_STORE.bridgeConfig } };
    return syncStoreCache;
  }
}

async function writeSyncStore(next: PersistedSyncStore): Promise<void> {
  syncStoreCache = next;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(SYNC_STORE_PATH, JSON.stringify(next), 'utf8');
  } catch (err) {
    console.warn('Warning: failed to persist .data/app-sync-store.json:', err);
  }
}

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (process.env.NODE_ENV !== 'production') {
    // Avoid colliding with the container's reverse-proxy port 8080 in dev mode
    if (Number.isFinite(envPort) && envPort > 0 && envPort !== 8080) {
      return envPort;
    }
    return 3000;
  }
  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

const PORT = resolvePort();
const MODEL_NAME = 'gemini-4-hydrogen';

async function createAiSession(): Promise<{ ai: GoogleGenAI; questionAnalysisSchema: Schema }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  const { GoogleGenAI, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  const questionAnalysisSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              description: 'Salah satu dari: pg, benar_salah, isian, esai',
            },
            prompt: {
              type: Type.STRING,
              description: 'Teks pertanyaan utama tanpa nomor urut di depan',
            },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Daftar opsi jawaban bersih tanpa huruf A./B./C./D./E. untuk soal pg; kosongkan jika bukan pg',
            },
            correctAnswer: {
              type: Type.STRING,
              description: 'Kunci jawaban: huruf A-E untuk pg, Benar/Salah untuk benar_salah, kata kunci singkat untuk isian, atau kosong untuk esai',
            },
            topic: {
              type: Type.STRING,
              description: 'Topik atau materi soal jika dapat diidentifikasi',
            },
            formulaNote: {
              type: Type.STRING,
              description: 'Rumus matematika/fisika/kimia jika ada pada soal',
            },
            difficulty: {
              type: Type.STRING,
              description: 'Salah satu dari: mudah, sedang, sulit',
            },
            points: {
              type: Type.NUMBER,
              description: 'Bobot poin soal (default 10 untuk PG/BS/Isian, 20 untuk Esai)',
            },
            explanation: {
              type: Type.STRING,
              description: 'Pembahasan atau rubrik penilaian singkat jika ada',
            },
          },
          required: ['type', 'prompt'],
        },
      },
    },
    required: ['questions'],
  };
  return { ai, questionAnalysisSchema };
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || (typeof status === 'number' && status >= 500);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '16mb' }));

  const sseClients = new Set<express.Response>();

  const broadcastSseEvent = (eventName: string, payload: unknown) => {
    const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(serialized);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, port: PORT });
  });

  app.get('/api/sync/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const store = await readSyncStore();
    sseClients.add(res);

    res.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        revision: store.revision,
        updatedAt: store.updatedAt,
        bridgeConfig: store.bridgeConfig,
      })}\n\n`
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get('/api/sync/bootstrap', async (req, res) => {
    const store = await readSyncStore();
    const skipState = req.query.includeState === '0';
    res.json({
      ok: true,
      bridgeConfig: store.bridgeConfig,
      dbState: skipState ? null : store.dbState,
      updatedAt: store.updatedAt,
      revision: store.revision,
    });
  });

  app.post('/api/sync/link', async (req, res) => {
    try {
      const store = await readSyncStore();
      const rawSheetId =
        typeof req.body?.spreadsheetId === 'string' ? req.body.spreadsheetId.trim() : '';
      const rawAppsScriptUrl =
        typeof req.body?.appsScriptUrl === 'string' ? req.body.appsScriptUrl.trim() : '';
      const linkedBy =
        typeof req.body?.linkedBy === 'string' ? req.body.linkedBy.trim() : 'Admin';

      if (
        rawAppsScriptUrl &&
        !/^https:\/\/script\.google(usercontent)?\.com\/.+/i.test(rawAppsScriptUrl)
      ) {
        res.status(400).json({ ok: false, error: 'URL Apps Script tidak valid.' });
        return;
      }

      const nextStore: PersistedSyncStore = {
        ...store,
        bridgeConfig: {
          spreadsheetId: rawSheetId || store.bridgeConfig.spreadsheetId,
          appsScriptUrl: rawAppsScriptUrl,
          linkedAt: new Date().toISOString(),
          linkedBy,
        },
      };
      await writeSyncStore(nextStore);
      broadcastSseEvent('link_updated', { bridgeConfig: nextStore.bridgeConfig });
      res.json({ ok: true, bridgeConfig: nextStore.bridgeConfig });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyimpan tautan.',
      });
    }
  });

  app.post('/api/sync/state', async (req, res) => {
    try {
      const store = await readSyncStore();
      const patch = req.body?.patch;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        res.status(400).json({ ok: false, error: 'Payload state tidak valid.' });
        return;
      }
      const clientSessionId =
        typeof req.body?.clientSessionId === 'string' ? req.body.clientSessionId : undefined;
      const actorName =
        typeof req.body?.actorName === 'string' ? req.body.actorName : undefined;
      const changedKeys = Array.isArray(req.body?.changedKeys)
        ? req.body.changedKeys.filter((k: unknown): k is string => typeof k === 'string')
        : undefined;

      const nextDbState: Record<string, unknown> = {
        ...(store.dbState || {}),
        ...(patch as Record<string, unknown>),
      };
      const nextStore: PersistedSyncStore = {
        ...store,
        dbState: nextDbState,
        updatedAt: new Date().toISOString(),
        revision: store.revision + 1,
      };
      await writeSyncStore(nextStore);
      broadcastSseEvent('state_updated', {
        revision: nextStore.revision,
        updatedAt: nextStore.updatedAt,
        patch,
        changedKeys,
        clientSessionId,
        actorName,
      });
      res.json({ ok: true, updatedAt: nextStore.updatedAt, revision: nextStore.revision });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyinkronkan state.',
      });
    }
  });

  app.get('/api/sheets/gviz-read', async (req, res) => {
    try {
      const spreadsheetId = String(req.query.spreadsheetId || '').trim();
      const tabName = String(req.query.tabName || '').trim();
      if (!/^[a-zA-Z0-9_-]{10,120}$/.test(spreadsheetId)) {
        res.status(400).json({ ok: false, error: 'Spreadsheet ID tidak valid.' });
        return;
      }
      if (!tabName || tabName.length > 80) {
        res.status(400).json({ ok: false, error: 'Nama sheet tidak valid.' });
        return;
      }
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        spreadsheetId
      )}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tabName)}`;
      const response = await fetch(gvizUrl, { redirect: 'follow' });
      const text = await response.text();
      if (!response.ok) {
        res.status(response.status).json({
          ok: false,
          error: `Google Sheets gviz merespons HTTP ${response.status}`,
        });
        return;
      }
      res.json({ ok: true, rawText: text });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membaca Google Sheets secara langsung.',
      });
    }
  });

  app.post('/api/exam/analyze-questions', async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      const rawSubject = req.body?.subject ?? req.body?.defaultSubject;
      const defaultSubject = typeof rawSubject === 'string' ? rawSubject.trim() : '';

      if (!rawText) {
        res.status(400).json({ error: 'Teks kumpulan soal tidak boleh kosong.' });
        return;
      }
      if (rawText.length > 120_000) {
        res.status(400).json({ error: 'Teks terlalu panjang (maksimal 120.000 karakter per analisis).' });
        return;
      }

      const { ai, questionAnalysisSchema } = await createAiSession();
      const systemInstruction = `Anda adalah asisten ahli penyusunan dan parsing soal ujian sekolah SMA di Indonesia.
Tugas Anda: ekstrak dan strukturkan SEMUA butir soal dari teks mentah yang ditempel guru ke format JSON terstruktur.
Aturan klasifikasi tipe:
- "pg": jika memiliki pilihan jawaban A/B/C/D/E (atau pilihan ganda). Bersihkan awalan seperti "A.", "b)", "C -" dari tiap elemen array options. correctAnswer harus berupa satu huruf kapital ("A", "B", "C", "D", atau "E"). Jika tanda * atau [benar] atau bagian Kunci menyebutkan jawaban, ekstrak huruf kuncinya.
- "benar_salah": jika soal berjenis Benar/Salah atau B/S. Set options: ["Benar", "Salah"] dan correctAnswer: "Benar" atau "Salah".
- "isian": jika pertanyaan meminta jawaban singkat / isian / titik-titik tanpa opsi A-E dan ada jawaban singkat. Jika ada beberapa variasi kunci, pisahkan dengan "|".
- "esai": jika soal uraian/penjelasan terbuka tanpa opsi pilihan ganda.
Pertahankan rumus, simbol matematika, teks bahasa Arab/Indonesia/Inggris apa adanya dengan rapi. Jangan menghapus soal apa pun.`;

      const userPrompt = `Mata pelajaran target: ${defaultSubject || 'Umum'}

Analisis kumpulan soal mentah berikut menjadi daftar soal terstruktur:
---
${rawText}
---`;

      const response = await callGeminiWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: questionAnalysisSchema,
          },
        })
      );

      const textOut = response.text || '{}';
      const parsed = JSON.parse(textOut) as { questions?: unknown[] };
      const list = Array.isArray(parsed.questions) ? parsed.questions : [];

      res.json({ questions: list });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menganalisis soal dengan AI.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : message.includes('GEMINI_API_KEY')
          ? 500
          : 502;
      console.error('[/api/exam/analyze-questions] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SMA IT AL ITTIHAD Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
