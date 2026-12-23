import type { StorySegment } from '../data/story';

// Gentle original holiday music-box arpeggio (MIDI frequencies in Hz)
// Key of F major — warm, peaceful bedtime storybook feeling
const MUSIC_BOX_NOTES: Array<{ freq: number; beat: number; dur: number }> = [
  // Bar 1 (Fmaj7)
  { freq: 349.23, beat: 0, dur: 1.8 },
  { freq: 440.0, beat: 0.75, dur: 1.6 },
  { freq: 523.25, beat: 1.5, dur: 1.6 },
  { freq: 659.25, beat: 2.25, dur: 1.9 },
  // Bar 2 (Dm7)
  { freq: 293.66, beat: 3.5, dur: 1.8 },
  { freq: 440.0, beat: 4.25, dur: 1.5 },
  { freq: 523.25, beat: 5.0, dur: 1.5 },
  { freq: 587.33, beat: 5.75, dur: 2.0 },
  // Bar 3 (Bbmaj7)
  { freq: 233.08, beat: 7.0, dur: 1.8 },
  { freq: 349.23, beat: 7.75, dur: 1.5 },
  { freq: 440.0, beat: 8.5, dur: 1.5 },
  { freq: 523.25, beat: 9.25, dur: 1.9 },
  // Bar 4 (C7sus4 -> C7)
  { freq: 261.63, beat: 10.5, dur: 1.8 },
  { freq: 392.0, beat: 11.25, dur: 1.5 },
  { freq: 440.0, beat: 12.0, dur: 1.5 },
  { freq: 587.33, beat: 12.5, dur: 1.4 },
  { freq: 523.25, beat: 13.0, dur: 2.0 },
  // Bar 5 (F - high tender twinkle)
  { freq: 349.23, beat: 14.5, dur: 1.8 },
  { freq: 523.25, beat: 15.25, dur: 1.5 },
  { freq: 698.46, beat: 16.0, dur: 2.1 },
  { freq: 659.25, beat: 17.0, dur: 1.6 },
  // Bar 6 (Gm7)
  { freq: 392.0, beat: 18.0, dur: 1.8 },
  { freq: 587.33, beat: 18.75, dur: 1.5 },
  { freq: 523.25, beat: 19.5, dur: 1.5 },
  { freq: 440.0, beat: 20.25, dur: 1.9 },
  // Bar 7 (C9)
  { freq: 261.63, beat: 21.5, dur: 1.8 },
  { freq: 392.0, beat: 22.25, dur: 1.5 },
  { freq: 466.16, beat: 23.0, dur: 1.5 },
  { freq: 523.25, beat: 23.75, dur: 2.2 },
  // Bar 8 (F resolve)
  { freq: 349.23, beat: 25.0, dur: 2.6 },
  { freq: 440.0, beat: 25.25, dur: 2.6 },
  { freq: 523.25, beat: 25.5, dur: 2.6 },
];

const LOOP_SECONDS = 21.5;
const BEAT_SECONDS = 0.78;

function scheduleMusicBoxTone(
  ctx: BaseAudioContext,
  destination: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  gainAmount: number
): void {
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const env = ctx.createGain();
  const hGain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);

  harmonic.type = 'triangle';
  harmonic.frequency.setValueAtTime(freq * 2, startTime);

  hGain.gain.setValueAtTime(0.18, startTime);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainAmount, startTime + 0.02);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(env);
  harmonic.connect(hGain);
  hGain.connect(env);
  env.connect(destination);

  osc.start(startTime);
  harmonic.start(startTime);
  osc.stop(startTime + duration + 0.08);
  harmonic.stop(startTime + duration + 0.08);
}

/**
 * Schedules the gentle holiday music-box bed across an arbitrary duration
 * on any AudioContext (live playback or export MediaStream mix).
 */
export function scheduleMusicBoxBed(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  totalDuration: number,
  gainAmount = 0.075
): void {
  let cursor = startTime;
  const end = startTime + totalDuration;

  while (cursor < end) {
    for (const note of MUSIC_BOX_NOTES) {
      const noteTime = cursor + note.beat * BEAT_SECONDS;
      if (noteTime >= end) break;
      const remaining = Math.min(note.dur * BEAT_SECONDS * 1.15, end - noteTime);
      if (remaining > 0.08) {
        scheduleMusicBoxTone(ctx, destination, note.freq, noteTime, remaining, gainAmount);
      }
    }
    cursor += LOOP_SECONDS;
  }
}

export class LiveMusicBoxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private running = false;
  private volume = 0.14;
  private nextLoopStart = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(0.45, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public start(): void {
    if (this.running) return;
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    this.running = true;
    this.nextLoopStart = ctx.currentTime + 0.06;
    this.scheduleNextLoop();

    this.timerId = window.setInterval(() => {
      if (!this.running || !this.ctx) return;
      if (this.ctx.currentTime + 3.0 >= this.nextLoopStart) {
        this.scheduleNextLoop();
      }
    }, 1000);
  }

  private scheduleNextLoop(): void {
    if (!this.ctx || !this.masterGain) return;
    const loopStart = Math.max(this.nextLoopStart, this.ctx.currentTime + 0.05);
    for (const note of MUSIC_BOX_NOTES) {
      scheduleMusicBoxTone(
        this.ctx,
        this.masterGain,
        note.freq,
        loopStart + note.beat * BEAT_SECONDS,
        note.dur * BEAT_SECONDS * 1.15,
        0.55
      );
    }
    this.nextLoopStart = loopStart + LOOP_SECONDS;
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      window.setTimeout(() => {
        if (!this.running && this.ctx) {
          void this.ctx.close();
          this.ctx = null;
          this.masterGain = null;
        }
      }, 280);
    }
  }
}

export interface TtsClip {
  blob: Blob;
  url: string;
  duration: number;
}

const clientTtsCache = new Map<string, TtsClip>();
const inflightRequests = new Map<string, Promise<TtsClip>>();

function makeClipKey(text: string, voice: string, mode: string): string {
  return `${voice}|${mode}|${text.trim()}`;
}

export function getCachedTtsClip(text: string, voice: string, mode: string): TtsClip | undefined {
  return clientTtsCache.get(makeClipKey(text, voice, mode));
}

async function measureAudioDuration(url: string, blob: Blob): Promise<number> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await tempCtx.decodeAudioData(arrayBuffer);
    const dur = decoded.duration;
    void tempCtx.close();
    if (Number.isFinite(dur) && dur > 0.2) {
      return dur;
    }
  } catch {
    // Fall through to HTMLAudio metadata fallback
  }

  return new Promise<number>((resolve) => {
    const audio = new Audio(url);
    audio.preload = 'metadata';
    const done = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0.2 ? audio.duration : 2.5;
      resolve(dur);
    };
    audio.addEventListener('loadedmetadata', done, { once: true });
    audio.addEventListener('error', () => resolve(2.5), { once: true });
    window.setTimeout(done, 1200);
  });
}

export async function fetchTtsClip(
  text: string,
  voice: string,
  mode: 'title' | 'story' | 'dialogue' | 'word'
): Promise<TtsClip> {
  const key = makeClipKey(text, voice, mode);
  const existing = clientTtsCache.get(key);
  if (existing) {
    return existing;
  }

  const inflight = inflightRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const requestPromise = (async () => {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, mode }),
    });

    if (!response.ok) {
      let message = `Speech service returned HTTP ${response.status}.`;
      try {
        const payload = (await response.json()) as { error?: string };
        if (payload?.error) {
          message = payload.error;
        }
      } catch {
        // Ignore JSON parse error
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const duration = await measureAudioDuration(url, blob);
    const clip: TtsClip = { blob, url, duration };
    clientTtsCache.set(key, clip);
    return clip;
  })();

  inflightRequests.set(key, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inflightRequests.delete(key);
  }
}

export async function decodeClipToAudioBuffer(
  ctx: BaseAudioContext,
  clip: TtsClip
): Promise<AudioBuffer> {
  const buffer = await clip.blob.arrayBuffer();
  return ctx.decodeAudioData(buffer.slice(0));
}

function formatSrtTime(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = Math.floor(clamped % 60);
  const millis = Math.floor((clamped - Math.floor(clamped)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(millis, 3)}`;
}

export function buildBilingualSrt(
  segments: StorySegment[],
  durations: Record<string, number>
): string {
  let cursor = 0;
  return segments
    .map((seg, i) => {
      const speechDur = durations[seg.id] ?? seg.estimatedDuration;
      const start = cursor;
      const end = cursor + speechDur + Math.min(0.25, seg.pauseAfter * 0.4);
      cursor += speechDur + seg.pauseAfter;
      return `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${seg.english}\n${seg.chinese}\n`;
    })
    .join('\n');
}

export function buildPlainScriptText(segments: StorySegment[]): string {
  const enLines = segments.map((s) => s.english).join('\n');
  const zhLines = segments.map((s) => s.chinese).join('\n');
  return `${enLines}\n\n---\n\n中文翻译\n${zhLines}\n`;
}

export function formatClockTime(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
