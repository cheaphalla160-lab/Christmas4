import { useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { StorySegment } from '../data/story';
import { formatClockTime } from '../lib/audio';
import type { SubtitleMode, SubtitlePlacement } from '../lib/videoExporter';

interface VideoStageProps {
  segments: StorySegment[];
  activeSegment: StorySegment;
  activeIndex: number;
  segmentProgress: number; // 0..1 across full segment duration
  speechProgress: number; // 0..1 across speech portion only
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioError: string | null;
  currentTime: number;
  totalDuration: number;
  subtitleMode: SubtitleMode;
  subtitlePlacement: SubtitlePlacement;
  playbackRate: number;
  isMuted: boolean;
  musicEnabled: boolean;
  hasStarted: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReplayLine: () => void;
  onSeek: (targetTime: number) => void;
  onSubtitleModeChange: (mode: SubtitleMode) => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onRetryAudio: () => void;
  onUseBrowserVoice: () => void;
  sceneStartTimes: number[];
}

const SPEED_OPTIONS = [0.75, 1, 1.25] as const;

export function VideoStage({
  segments,
  activeSegment,
  activeIndex,
  segmentProgress,
  speechProgress,
  isPlaying,
  isLoadingAudio,
  audioError,
  currentTime,
  totalDuration,
  subtitleMode,
  subtitlePlacement,
  playbackRate,
  isMuted,
  musicEnabled,
  hasStarted,
  onTogglePlay,
  onPrev,
  onNext,
  onReplayLine,
  onSeek,
  onSubtitleModeChange,
  onPlaybackRateChange,
  onToggleMute,
  onToggleMusic,
  onRetryAudio,
  onUseBrowserVoice,
  sceneStartTimes,
}: VideoStageProps) {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  // Compute smooth Ken Burns transform directly from segment progress (GPU composited)
  const motionStyle = useMemo(() => {
    const t = Math.max(0, Math.min(1, segmentProgress));
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const { fromScale, toScale, fromX, toX, fromY, toY } = activeSegment.motion;
    const scale = fromScale + (toScale - fromScale) * eased;
    const x = fromX + (toX - fromX) * eased;
    const y = fromY + (toY - fromY) * eased;
    return {
      transform: `scale(${scale.toFixed(4)}) translate3d(${x.toFixed(3)}%, ${y.toFixed(3)}%, 0)`,
    };
  }, [activeSegment.motion, segmentProgress]);

  // Deterministic particle positions for ambient snow / breeze / golden dust motes
  const particles = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      return {
        id: i,
        left: `${(r1 * 100).toFixed(1)}%`,
        top: `${(r2 * 85).toFixed(1)}%`,
        size: i % 3 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
        duration: `${(7 + r2 * 6).toFixed(1)}s`,
        delay: `${(-r1 * 11).toFixed(1)}s`,
      };
    });
  }, []);

  const uniqueImages = useMemo(
    () => Array.from(new Set(segments.map((s) => s.imageUrl))),
    [segments]
  );

  // Word-by-word reading highlight for English learners
  const englishWords = useMemo(
    () => activeSegment.english.split(/\s+/).filter(Boolean),
    [activeSegment.english]
  );
  const activeWordIndex = useMemo(() => {
    if (!hasStarted || activeSegment.isTitle || speechProgress <= 0) return -1;
    if (speechProgress >= 1) return englishWords.length;
    return Math.min(
      englishWords.length - 1,
      Math.floor(speechProgress * englishWords.length)
    );
  }, [hasStarted, activeSegment.isTitle, speechProgress, englishWords.length]);

  const showEn = subtitleMode === 'both' || subtitleMode === 'en';
  const showZh = subtitleMode === 'both' || subtitleMode === 'zh';

  const handleToggleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  const renderSubtitleText = (isOverlay: boolean) => {
    if (subtitleMode === 'off') return null;

    return (
      <div className="max-w-3xl mx-auto text-center px-4">
        {showEn && (
          <p
            className={`${
              isOverlay
                ? 'text-xl sm:text-2xl lg:text-[26px] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]'
                : 'text-xl sm:text-2xl lg:text-[27px] text-[#f8f3ea]'
            } font-semibold tracking-[-0.01em] leading-snug text-balance`}
          >
            {englishWords.map((word, wi) => {
              const isSpoken = hasStarted && !activeSegment.isTitle && wi === activeWordIndex;
              return (
                <span
                  key={`${activeSegment.id}-${wi}`}
                  className={`transition-colors duration-150 ${
                    isSpoken ? 'text-[#f3cc7a]' : ''
                  }`}
                >
                  {word}
                  {wi < englishWords.length - 1 ? ' ' : ''}
                </span>
              );
            })}
          </p>
        )}

        {showZh && (
          <p
            className={`font-zh ${showEn ? 'mt-2' : ''} ${
              isOverlay
                ? 'text-base sm:text-lg lg:text-[20px] text-[#efe8d8] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]'
                : 'text-base sm:text-lg lg:text-[20px] text-[#cec6b7]'
            } font-medium leading-relaxed`}
          >
            {activeSegment.chinese}
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      ref={stageContainerRef}
      className="w-full bg-[#161b26] border border-white/10 rounded-xl overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.45)] flex flex-col justify-center"
    >
      {/* 16:9 Animated Illustration Frame */}
      <div
        className="relative w-full aspect-video bg-[#0f131b] overflow-hidden select-none"
        onClick={onTogglePlay}
        role="button"
        tabIndex={0}
        aria-label={isPlaying ? 'Pause video' : 'Play video'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay();
          }
        }}
      >
        {/* Crossfading illustrated layers */}
        {uniqueImages.map((url) => {
          const isActive = activeSegment.imageUrl === url;
          const isFailed = failedUrls[url];

          if (isFailed) {
            return (
              <div
                key={url}
                className={`absolute inset-0 transition-opacity duration-700 bg-gradient-to-br from-[#1d273b] via-[#181e2c] to-[#2c1f23] flex items-center justify-center ${
                  isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <div className="text-center px-6">
                  <p className="font-display text-2xl text-[#f6f1e8]">
                    {activeSegment.sceneLabel}
                  </p>
                  <p className="text-sm text-[#b7b0a3] mt-1">{activeSegment.imageAlt}</p>
                </div>
              </div>
            );
          }

          return (
            <img
              key={url}
              src={url}
              alt={isActive ? activeSegment.imageAlt : ''}
              referrerPolicy="no-referrer"
              onError={() => setFailedUrls((prev) => ({ ...prev, [url]: true }))}
              style={isActive ? motionStyle : { transform: 'scale(1.07)' }}
              className={`absolute inset-0 w-full h-full object-cover will-change-transform transition-opacity duration-700 ease-out ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            />
          );
        })}

        {/* Ambient snow / warm floating dust motes */}
        {(activeSegment.atmosphere === 'snow' || activeSegment.atmosphere === 'breeze') && (
          <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden" aria-hidden="true">
            {particles.map((p) => (
              <span
                key={p.id}
                className="absolute rounded-full bg-white/80 animate-snow-fall"
                style={{
                  left: p.left,
                  top: '-6%',
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animationDuration: activeSegment.atmosphere === 'breeze' ? '4.8s' : p.duration,
                  animationDelay: p.delay,
                  filter: p.size >= 4 ? 'blur(0.6px)' : 'none',
                }}
              />
            ))}
          </div>
        )}

        {(activeSegment.atmosphere === 'twinkle' ||
          activeSegment.atmosphere === 'sunbeams' ||
          activeSegment.atmosphere === 'warm') && (
          <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden" aria-hidden="true">
            {particles.slice(0, 18).map((p) => (
              <span
                key={p.id}
                className="absolute rounded-full animate-mote-float"
                style={{
                  left: p.left,
                  top: p.top,
                  width: `${p.size + 1}px`,
                  height: `${p.size + 1}px`,
                  backgroundColor:
                    activeSegment.atmosphere === 'sunbeams'
                      ? 'rgba(255, 232, 168, 0.72)'
                      : 'rgba(247, 214, 130, 0.6)',
                  animationDuration: p.duration,
                  animationDelay: p.delay,
                  boxShadow: '0 0 8px rgba(247, 214, 130, 0.45)',
                }}
              />
            ))}
          </div>
        )}

        {/* Title Card Overlay on Scene 0 */}
        {activeSegment.isTitle && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-t from-[#10141f]/78 via-[#10141f]/42 to-[#10141f]/22 pointer-events-none px-6 text-center">
            <p className="text-xs sm:text-sm tracking-[0.18em] text-[#e7cf9a] font-medium mb-3">
              English Learning Short Story
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[62px] font-semibold text-[#fffaf2] leading-tight tracking-[-0.02em] text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
              A Christmas Wish
            </h1>
            <p className="font-zh text-xl sm:text-2xl text-[#ead8ae] mt-3 font-medium drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
              一个圣诞愿望
            </p>
          </div>
        )}

        {/* Overlay Subtitle Mode (optional toggle) */}
        {subtitlePlacement === 'overlay' && subtitleMode !== 'off' && (
          <div className="absolute inset-x-0 bottom-0 z-30 pt-16 pb-6 sm:pb-8 bg-gradient-to-t from-[#0b0e16]/88 via-[#0b0e16]/52 to-transparent pointer-events-none">
            {renderSubtitleText(true)}
          </div>
        )}

        {/* Subtle scene caption in top-left corner */}
        <div className="absolute top-4 left-4 z-30 pointer-events-none">
          <span className="text-xs font-medium text-[#f6f1e8]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] tabular-nums">
            {activeSegment.sceneLabel}
            <span className="mx-1.5 opacity-60">·</span>
            {activeIndex + 1} / {segments.length}
          </span>
        </div>

        {/* Center Play Overlay before first start or when paused */}
        {!isPlaying && (
          <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
            <div
              className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full flex items-center justify-center bg-[#12161f]/75 border border-white/25 backdrop-blur-sm text-[#fffaf2] shadow-[0_12px_36px_rgba(0,0,0,0.45)] transition-transform duration-200 ${
                hasStarted ? 'scale-95 opacity-90' : 'scale-100 opacity-100 mt-36 sm:mt-40'
              }`}
            >
              <Play className="w-7 h-7 sm:w-8 sm:h-8 ml-1 fill-current" />
            </div>
          </div>
        )}

        {/* Subtle loading indicator while synthesizing speech */}
        {isLoadingAudio && (
          <div className="absolute top-4 right-4 z-30 pointer-events-none bg-[#12161f]/78 border border-white/15 backdrop-blur-sm rounded-md px-2.5 py-1 text-xs text-[#e7cf9a]">
            Preparing narration...
          </div>
        )}
      </div>

      {/* Dedicated Subtitle Strip DIRECTLY BELOW the Video Frame (default mode) */}
      {subtitlePlacement === 'below' && (
        <div className="min-h-[112px] sm:min-h-[124px] bg-[#12161f] border-t border-white/10 flex flex-col items-center justify-center py-5 px-4 sm:px-8">
          {subtitleMode === 'off' ? (
            <p className="text-sm text-[#8b8579]">
              Subtitles are hidden for listening practice.
            </p>
          ) : (
            renderSubtitleText(false)
          )}
        </div>
      )}

      {/* Audio Error Callout (never silently swallows server errors) */}
      {audioError && (
        <div className="bg-[#2c1c20] border-t border-[#c84b4b]/40 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#f7d8d8]">
          <span>Narration error: {audioError}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRetryAudio}
              className="underline underline-offset-2 text-white hover:text-[#f3cc7a] whitespace-nowrap"
            >
              Retry AI Voice
            </button>
            <button
              type="button"
              onClick={onUseBrowserVoice}
              className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white whitespace-nowrap transition-colors"
            >
              Switch to Browser Voice
            </button>
          </div>
        </div>
      )}

      {/* Sleek Transport & Learning Control Bar */}
      <div className="bg-[#181e29] border-t border-white/10 px-4 sm:px-5 pt-3 pb-3.5 space-y-2.5">
        {/* Scrubbable Progress Track with Scene Tick Marks */}
        <div className="relative flex items-center h-5">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full bg-[#c84b4b] transition-[width] duration-75 ease-linear"
              style={{
                width: `${totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0}%`,
              }}
            />
          </div>
          {/* Scene tick dividers */}
          {sceneStartTimes.slice(1).map((t, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="absolute w-[2px] h-2 bg-[#181e29]/90 pointer-events-none"
              style={{
                left: `${totalDuration > 0 ? Math.min(99.5, (t / totalDuration) * 100) : 0}%`,
              }}
            />
          ))}
          <input
            type="range"
            min={0}
            max={Math.max(1, totalDuration)}
            step={0.05}
            value={Math.min(currentTime, totalDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek video timeline"
            className="video-range relative z-10 w-full cursor-pointer"
          />
        </div>

        {/* Bottom Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Playback transport + timestamp */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={activeIndex === 0}
              aria-label="Previous sentence"
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#d8d0c1] hover:text-white hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-md flex items-center justify-center bg-[#c84b4b] hover:bg-[#b23e3e] text-white transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 ml-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={activeIndex === segments.length - 1}
              aria-label="Next sentence"
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#d8d0c1] hover:text-white hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onReplayLine}
              aria-label="Replay current sentence"
              title="Replay current sentence (R)"
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#b7b0a3] hover:text-white hover:bg-white/8 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <span className="ml-2 text-xs sm:text-[13px] text-[#c7c0b3] tabular-nums whitespace-nowrap shrink-0">
              {formatClockTime(currentTime)} <span className="text-[#6e6a63]">/</span>{' '}
              {formatClockTime(totalDuration)}
            </span>
          </div>

          {/* Right: Bilingual subtitle switcher, speed, music box, audio, fullscreen */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            {/* Segmented Subtitle Control */}
            <div
              className="flex items-center p-0.5 rounded-md bg-[#11151d] border border-white/8"
              role="group"
              aria-label="Subtitle language mode"
            >
              {(
                [
                  { id: 'both', label: 'EN + 中文' },
                  { id: 'en', label: 'EN' },
                  { id: 'zh', label: '中文' },
                  { id: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSubtitleModeChange(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                    subtitleMode === opt.id
                      ? 'bg-[#2a3345] text-[#f8f3ea]'
                      : 'text-[#9d978c] hover:text-[#e6dfd3]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Speed Selector */}
            <div
              className="flex items-center p-0.5 rounded-md bg-[#11151d] border border-white/8"
              role="group"
              aria-label="Playback speed"
            >
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onPlaybackRateChange(rate)}
                  className={`px-2 py-1 text-xs font-medium rounded-[4px] tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                    playbackRate === rate
                      ? 'bg-[#2a3345] text-[#f8f3ea]'
                      : 'text-[#9d978c] hover:text-[#e6dfd3]'
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={musicEnabled ? 'Mute background music box' : 'Enable background music box'}
              title={musicEnabled ? 'Music box on' : 'Music box off'}
              className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
                musicEnabled
                  ? 'text-[#e7cf9a] bg-[#e7cf9a]/12 hover:bg-[#e7cf9a]/18'
                  : 'text-[#8b8579] hover:text-white hover:bg-white/8'
              }`}
            >
              <Music className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#d8d0c1] hover:text-white hover:bg-white/8 transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#d8d0c1] hover:text-white hover:bg-white/8 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
