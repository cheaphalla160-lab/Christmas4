import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Allowed storyteller voices for Gemini 3.8 Flash Lite TTS
const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);

// Module-scope client configured for v1beta as required by gemini-3.8-flash-lite-tts
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CachedAudio {
  wavBuffer: Buffer;
  createdAt: number;
}

const MAX_CACHE_ENTRIES = 120;
const ttsCache = new Map<string, CachedAudio>();

function setCacheEntry(key: string, wavBuffer: Buffer): void {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, { wavBuffer, createdAt: Date.now() });
}

function getErrorStatus(error: unknown): number {
  if (typeof error === 'object' && error !== null) {
    const e = error as { status?: number; statusCode?: number; code?: number };
    if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) {
      return e.status;
    }
    if (typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600) {
      return e.statusCode;
    }
    if (typeof e.code === 'number' && e.code >= 400 && e.code < 600) {
      return e.code;
    }
  }
  return 500;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Speech generation failed unexpectedly.';
}

async function synthesizeSpeechWav(
  text: string,
  voice: string,
  style: string,
  attempt = 0
): Promise<Buffer> {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error('No audio data returned by speech synthesis model.');
    }

    // Unary gemini-3.8-flash-lite-tts returns a complete 24kHz mono 16-bit WAV buffer.
    return Buffer.from(audio.data, 'base64');
  } catch (error) {
    const status = getErrorStatus(error);
    const shouldRetry = attempt < 2 && (status === 429 || status === 500 || status === 503);
    if (shouldRetry) {
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return synthesizeSpeechWav(text, voice, style, attempt + 1);
    }
    throw error;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';
      const rawMode = typeof req.body?.mode === 'string' ? req.body.mode : 'story';

      if (!rawText) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      if (rawText.length > 400) {
        res.status(400).json({ error: 'Text must be 400 characters or fewer.' });
        return;
      }

      const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Kore';
      const style =
        rawMode === 'word'
          ? 'Clear, gentle English pronunciation teacher speaking slowly and distinctly'
          : rawMode === 'title'
            ? 'Warm, gentle storybook narrator introducing a cozy Christmas bedtime tale, slow and expressive'
            : rawMode === 'dialogue'
              ? 'Warm, expressive children storybook narrator with soft wonder and bright cheerful smile, clear slow English pronunciation for learners'
              : 'Warm, gentle, calm children storybook narrator speaking clear, unhurried English for language learners';

      const cacheKey = `${voice}|${rawMode}|${rawText}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(cached.wavBuffer);
        return;
      }

      const wavBuffer = await synthesizeSpeechWav(rawText, voice, style);
      setCacheEntry(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wavBuffer);
    } catch (error) {
      const status = getErrorStatus(error);
      const message = getErrorMessage(error);
      console.error('[/api/tts] error:', status, message);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
