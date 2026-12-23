import type { StorySegment } from '../data/story';
import {
  decodeClipToAudioBuffer,
  fetchTtsClip,
  scheduleMusicBoxBed,
  type TtsClip,
} from './audio';

export type SubtitleMode = 'both' | 'en' | 'zh' | 'off';
export type SubtitlePlacement = 'below' | 'overlay';

export interface ExportOptions {
  segments: StorySegment[];
  voice: string;
  subtitleMode: SubtitleMode;
  subtitlePlacement: SubtitlePlacement;
  includeMusic: boolean;
  musicVolume: number;
  playbackRate: number;
  useAiVoice: boolean;
  onProgress: (percent: number, stage: string) => void;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
}

function createParticles(count: number, width: number, height: number): Particle[] {
  const items: Particle[] = [];
  for (let i = 0; i < count; i++) {
    // Deterministic seeded-like distribution using index ratios
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 43758.5453;
    const s3 = Math.sin(i * 39.425) * 43758.5453;
    const rand1 = s1 - Math.floor(s1);
    const rand2 = s2 - Math.floor(s2);
    const rand3 = s3 - Math.floor(s3);
    items.push({
      x: rand1 * width,
      y: rand2 * height,
      r: 1.4 + rand3 * 2.6,
      vx: -6 + rand3 * 18,
      vy: 14 + rand1 * 24,
      phase: rand2 * Math.PI * 2,
      alpha: 0.3 + rand3 * 0.5,
    });
  }
  return items;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load scene image: ${src}`));
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  // Handle both English spaces and Chinese character wrapping
  const hasSpaces = /\s/.test(text);
  const tokens = hasSpaces ? text.split(' ') : Array.from(text);
  const separator = hasSpaces ? ' ' : '';
  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const candidate = current ? `${current}${separator}${token}` : token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = token;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCoverKenBurns(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  progress: number,
  motion: StorySegment['motion'],
  alpha = 1
): void {
  const t = Math.max(0, Math.min(1, progress));
  // Smooth ease-in-out
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const scale = motion.fromScale + (motion.toScale - motion.fromScale) * eased;
  const panX = (motion.fromX + (motion.toX - motion.fromX) * eased) / 100;
  const panY = (motion.fromY + (motion.toY - motion.fromY) * eased) / 100;

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = dw / dh;

  let drawW = dw;
  let drawH = dh;
  if (imgRatio > targetRatio) {
    drawH = dh * scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = dw * scale;
    drawH = drawW / imgRatio;
  }

  const x = dx + (dw - drawW) / 2 + panX * dw;
  const y = dy + (dh - drawH) / 2 + panY * dh;

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, drawW, drawH);
  ctx.restore();
}

function drawAtmosphere(
  ctx: CanvasRenderingContext2D,
  atmosphere: StorySegment['atmosphere'],
  particles: Particle[],
  elapsed: number,
  width: number,
  height: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  if (atmosphere === 'snow' || atmosphere === 'breeze') {
    const speedX = atmosphere === 'breeze' ? -42 : 12;
    const speedY = atmosphere === 'breeze' ? 16 : 26;
    for (const p of particles) {
      const px = ((p.x + elapsed * (speedX + p.vx * 0.4) + Math.sin(elapsed + p.phase) * 10) % width + width) % width;
      const py = ((p.y + elapsed * (speedY + p.vy * 0.4)) % height + height) % height;
      ctx.beginPath();
      ctx.fillStyle = atmosphere === 'breeze'
        ? `rgba(255, 248, 232, ${p.alpha * 0.65})`
        : `rgba(255, 255, 255, ${p.alpha * 0.72})`;
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (atmosphere === 'twinkle' || atmosphere === 'sunbeams' || atmosphere === 'warm') {
    for (const p of particles.slice(0, 26)) {
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 1.15 + p.phase));
      const px = (p.x + Math.sin(elapsed * 0.4 + p.phase) * 14 + width) % width;
      const py = (p.y + Math.cos(elapsed * 0.3 + p.phase) * 12 + height) % height;
      ctx.beginPath();
      ctx.fillStyle = atmosphere === 'sunbeams'
        ? `rgba(255, 232, 168, ${p.alpha * pulse * 0.65})`
        : `rgba(247, 210, 122, ${p.alpha * pulse * 0.55})`;
      ctx.arc(px, py, p.r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function chooseMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const candidate of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export async function exportShortVideo(options: ExportOptions): Promise<{ blob: Blob; filename: string }> {
  const {
    segments,
    voice,
    subtitleMode,
    subtitlePlacement,
    includeMusic,
    musicVolume,
    playbackRate,
    useAiVoice,
    onProgress,
  } = options;

  const WIDTH = 1280;
  const HEIGHT = 720;
  const SUBTITLE_BAR_H = subtitlePlacement === 'below' && subtitleMode !== 'off' ? 168 : 0;
  const ART_H = HEIGHT - SUBTITLE_BAR_H;

  onProgress(5, 'Loading storybook illustrations');

  // Preload unique images
  const uniqueUrls = Array.from(new Set(segments.map((s) => s.imageUrl)));
  const imageMap = new Map<string, HTMLImageElement>();
  await Promise.all(
    uniqueUrls.map(async (url) => {
      const img = await loadImage(url);
      imageMap.set(url, img);
    })
  );

  // Prepare audio context for mixing narration + music box into recorder stream
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  await audioCtx.resume();
  const destination = audioCtx.createMediaStreamDestination();

  // Fetch & decode narration clips if using AI voice
  const clipBuffers = new Map<string, AudioBuffer>();
  const segDurations: number[] = [];

  if (useAiVoice) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      onProgress(
        10 + Math.round((i / segments.length) * 32),
        `Preparing voice narration (${i + 1}/${segments.length})`
      );
      try {
        const clip: TtsClip = await fetchTtsClip(seg.english, voice, seg.mode);
        const decoded = await decodeClipToAudioBuffer(audioCtx, clip);
        clipBuffers.set(seg.id, decoded);
        segDurations.push(decoded.duration / playbackRate + seg.pauseAfter);
      } catch {
        // Fallback timing if a single segment fails during export
        segDurations.push(seg.estimatedDuration / playbackRate + seg.pauseAfter);
      }
    }
  } else {
    for (const seg of segments) {
      segDurations.push(seg.estimatedDuration / playbackRate + seg.pauseAfter);
    }
  }

  const timeline: Array<{ seg: StorySegment; start: number; end: number; speechDur: number }> = [];
  let cursor = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const totalSeg = segDurations[i];
    const speechDur = Math.max(0.5, totalSeg - seg.pauseAfter);
    timeline.push({
      seg,
      start: cursor,
      end: cursor + totalSeg,
      speechDur,
    });
    cursor += totalSeg;
  }
  const totalDuration = cursor;

  // Create offscreen canvas & stream
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize video export canvas.');
  }

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);

  const mimeType = chooseMimeType();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      reject(new Error('Video recording encountered an error.'));
    };
  });

  // Schedule audio tracks onto the recording AudioContext timeline
  const audioStartOffset = audioCtx.currentTime + 0.12;
  if (includeMusic) {
    scheduleMusicBoxBed(
      audioCtx,
      destination,
      audioStartOffset,
      totalDuration,
      Math.max(0.02, musicVolume * 0.45)
    );
  }

  for (const item of timeline) {
    const buf = clipBuffers.get(item.seg.id);
    if (buf) {
      const source = audioCtx.createBufferSource();
      source.buffer = buf;
      source.playbackRate.value = playbackRate;
      const gain = audioCtx.createGain();
      gain.gain.value = 1.0;
      source.connect(gain);
      gain.connect(destination);
      source.start(audioStartOffset + item.start);
    }
  }

  onProgress(45, 'Recording video with bilingual subtitles');
  recorder.start(200);

  const particles = createParticles(42, WIDTH, ART_H);
  const startWallTime = performance.now();

  await new Promise<void>((resolve) => {
    const renderFrame = () => {
      const elapsed = (performance.now() - startWallTime) / 1000;
      if (elapsed >= totalDuration) {
        resolve();
        return;
      }

      const activeIdx = timeline.findIndex((t) => elapsed >= t.start && elapsed < t.end);
      const idx = activeIdx === -1 ? timeline.length - 1 : activeIdx;
      const current = timeline[idx];
      const prev = idx > 0 ? timeline[idx - 1] : null;
      const localElapsed = elapsed - current.start;
      const localDuration = current.end - current.start;
      const localProgress = Math.max(0, Math.min(1, localElapsed / localDuration));

      // Clear background
      ctx.fillStyle = '#12161f';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      const currentImg = imageMap.get(current.seg.imageUrl);
      const prevImg = prev ? imageMap.get(prev.seg.imageUrl) : null;
      const sameImage = prev && prev.seg.imageUrl === current.seg.imageUrl;
      const crossfadeDur = 0.7;

      if (prevImg && !sameImage && localElapsed < crossfadeDur) {
        const fade = localElapsed / crossfadeDur;
        drawCoverKenBurns(ctx, prevImg, 0, 0, WIDTH, ART_H, 1, prev!.seg.motion, 1);
        if (currentImg) {
          drawCoverKenBurns(ctx, currentImg, 0, 0, WIDTH, ART_H, localProgress, current.seg.motion, fade);
        }
      } else if (currentImg) {
        drawCoverKenBurns(ctx, currentImg, 0, 0, WIDTH, ART_H, localProgress, current.seg.motion, 1);
      }

      // Soft ambient particle layer
      drawAtmosphere(ctx, current.seg.atmosphere, particles, elapsed, WIDTH, ART_H);

      // Opening title card scrim & elegant display heading
      if (current.seg.isTitle) {
        const grad = ctx.createLinearGradient(0, ART_H * 0.2, 0, ART_H);
        grad.addColorStop(0, 'rgba(14, 18, 28, 0.25)');
        grad.addColorStop(0.55, 'rgba(14, 18, 28, 0.58)');
        grad.addColorStop(1, 'rgba(14, 18, 28, 0.76)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, WIDTH, ART_H);

        const titleAlpha =
          localElapsed < 0.45
            ? localElapsed / 0.45
            : localElapsed > localDuration - 0.5
              ? Math.max(0, (localDuration - localElapsed) / 0.5)
              : 1;

        ctx.save();
        ctx.globalAlpha = titleAlpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '600 66px Fraunces, Georgia, serif';
        ctx.fillStyle = '#fdf8ef';
        ctx.fillText('A Christmas Wish', WIDTH / 2, ART_H * 0.45);
        ctx.font = '500 32px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#e7cf9a';
        ctx.fillText('一个圣诞愿望', WIDTH / 2, ART_H * 0.58);
        ctx.restore();
      }

      // Subtitles band (below frame or overlay)
      if (subtitleMode !== 'off') {
        const showEn = subtitleMode === 'both' || subtitleMode === 'en';
        const showZh = subtitleMode === 'both' || subtitleMode === 'zh';

        if (subtitlePlacement === 'below') {
          ctx.fillStyle = '#12161f';
          ctx.fillRect(0, ART_H, WIDTH, SUBTITLE_BAR_H);

          // Subtle top hairline divider separating video frame & subtitle band
          ctx.fillStyle = 'rgba(246, 241, 232, 0.1)';
          ctx.fillRect(0, ART_H, WIDTH, 1);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const maxTextW = WIDTH - 140;
          if (showEn && showZh) {
            ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
            const enLines = wrapTextLines(ctx, current.seg.english, maxTextW);
            const enStartY = enLines.length > 1 ? ART_H + 42 : ART_H + 58;
            ctx.fillStyle = '#f8f3ea';
            enLines.slice(0, 2).forEach((line, li) => {
              ctx.fillText(line, WIDTH / 2, enStartY + li * 36);
            });

            ctx.font = '500 26px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
            const zhY = enLines.length > 1 ? ART_H + 124 : ART_H + 114;
            ctx.fillStyle = '#d8d0c1';
            ctx.fillText(current.seg.chinese, WIDTH / 2, zhY);
          } else if (showEn) {
            ctx.font = '600 34px "Plus Jakarta Sans", system-ui, sans-serif';
            const enLines = wrapTextLines(ctx, current.seg.english, maxTextW);
            const enStartY = enLines.length > 1 ? ART_H + 64 : ART_H + SUBTITLE_BAR_H / 2;
            ctx.fillStyle = '#f8f3ea';
            enLines.slice(0, 2).forEach((line, li) => {
              ctx.fillText(line, WIDTH / 2, enStartY + li * 42);
            });
          } else if (showZh) {
            ctx.font = '500 34px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#f8f3ea';
            ctx.fillText(current.seg.chinese, WIDTH / 2, ART_H + SUBTITLE_BAR_H / 2);
          }
        } else {
          // Overlay mode over measured bottom contrast scrim
          const scrim = ctx.createLinearGradient(0, ART_H - 220, 0, ART_H);
          scrim.addColorStop(0, 'rgba(12, 16, 24, 0)');
          scrim.addColorStop(0.55, 'rgba(12, 16, 24, 0.58)');
          scrim.addColorStop(1, 'rgba(12, 16, 24, 0.86)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, ART_H - 220, WIDTH, 220);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const maxTextW = WIDTH - 140;
          if (showEn && showZh) {
            ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
            const enLines = wrapTextLines(ctx, current.seg.english, maxTextW);
            const enStartY = enLines.length > 1 ? ART_H - 122 : ART_H - 96;
            ctx.fillStyle = '#ffffff';
            enLines.slice(0, 2).forEach((line, li) => {
              ctx.fillText(line, WIDTH / 2, enStartY + li * 38);
            });
            ctx.font = '500 26px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#e7dfd0';
            ctx.fillText(current.seg.chinese, WIDTH / 2, ART_H - 42);
          } else if (showEn) {
            ctx.font = '600 34px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(current.seg.english, WIDTH / 2, ART_H - 58);
          } else {
            ctx.font = '500 32px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(current.seg.chinese, WIDTH / 2, ART_H - 58);
          }
        }
      }

      // Fade in from dark at start & gently fade out on final second
      if (elapsed < 0.45) {
        ctx.fillStyle = `rgba(18, 22, 31, ${1 - elapsed / 0.45})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      } else if (elapsed > totalDuration - 0.85) {
        const out = Math.min(1, (elapsed - (totalDuration - 0.85)) / 0.85);
        ctx.fillStyle = `rgba(18, 22, 31, ${out})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }

      const pct = 45 + Math.round((elapsed / totalDuration) * 53);
      onProgress(Math.min(98, pct), `Recording video (${Math.round((elapsed / totalDuration) * 100)}%)`);
      window.setTimeout(renderFrame, 33);
    };

    renderFrame();
  });

  recorder.stop();
  const blob = await stopPromise;
  void audioCtx.close();

  onProgress(100, 'Video ready');
  return {
    blob,
    filename: 'a-christmas-wish-bilingual.webm',
  };
}
