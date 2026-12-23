import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STORY_SEGMENTS,
  VOCABULARY_ITEMS,
} from './data/story';
import {
  buildBilingualSrt,
  buildPlainScriptText,
  fetchTtsClip,
  getCachedTtsClip,
  LiveMusicBoxEngine,
} from './lib/audio';
import {
  exportShortVideo,
  type SubtitleMode,
  type SubtitlePlacement,
} from './lib/videoExporter';
import { VideoStage } from './components/VideoStage';
import { ScriptPanel } from './components/ScriptPanel';
import { VocabularySection } from './components/VocabularySection';
import { ExportSection } from './components/ExportSection';

function triggerDownload(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return url;
}

export default function App() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [segmentElapsed, setSegmentElapsed] = useState(0);
  const [speechDurations, setSpeechDurations] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const seg of STORY_SEGMENTS) {
      init[seg.id] = seg.estimatedDuration;
    }
    return init;
  });

  // Playback & learning preferences
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>('both');
  const [subtitlePlacement, setSubtitlePlacement] = useState<SubtitlePlacement>('below');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [voice, setVoice] = useState('Kore');
  const [useAiVoice, setUseAiVoice] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicVolume, setMusicVolume] = useState(0.14);

  // Audio loading & error state
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportUrl, setLastExportUrl] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicBoxRef = useRef<LiveMusicBoxEngine | null>(null);
  const playTokenRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const segmentStartWallRef = useRef<number>(0);
  const activeSpeechDurRef = useRef<number>(STORY_SEGMENTS[0].estimatedDuration);
  const speechFinishedRef = useRef<boolean>(false);

  const activeSegment = STORY_SEGMENTS[activeIndex] ?? STORY_SEGMENTS[0];

  // Computed cumulative timeline based on latest known speech durations & playbackRate
  const { sceneStartTimes, totalDuration } = useMemo(() => {
    const starts: number[] = [];
    let cursor = 0;
    for (const seg of STORY_SEGMENTS) {
      starts.push(cursor);
      const speechDur = (speechDurations[seg.id] ?? seg.estimatedDuration) / playbackRate;
      cursor += speechDur + seg.pauseAfter;
    }
    return { sceneStartTimes: starts, totalDuration: cursor };
  }, [speechDurations, playbackRate]);

  const activeSpeechDuration = useMemo(() => {
    return (speechDurations[activeSegment.id] ?? activeSegment.estimatedDuration) / playbackRate;
  }, [speechDurations, activeSegment, playbackRate]);

  const activeFullDuration = activeSpeechDuration + activeSegment.pauseAfter;
  const currentTime = (sceneStartTimes[activeIndex] ?? 0) + Math.min(segmentElapsed, activeFullDuration);
  const segmentProgress = activeFullDuration > 0 ? Math.min(1, segmentElapsed / activeFullDuration) : 0;
  const speechProgress = activeSpeechDuration > 0 ? Math.min(1, segmentElapsed / activeSpeechDuration) : 0;

  // Keep refs in sync
  useEffect(() => {
    activeSpeechDurRef.current = activeSpeechDuration;
  }, [activeSpeechDuration]);

  // Stop any currently active speech or timers
  const stopActiveNarration = useCallback(() => {
    playTokenRef.current += 1;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsLoadingAudio(false);
  }, []);

  // Manage gentle Music Box ambient bed alongside play/mute/toggle state
  useEffect(() => {
    if (!musicBoxRef.current) {
      musicBoxRef.current = new LiveMusicBoxEngine();
    }
    const engine = musicBoxRef.current;
    engine.setVolume(isMuted ? 0 : musicVolume);

    if (isPlaying && musicEnabled && !isMuted && !isExporting) {
      engine.start();
    } else {
      engine.stop();
    }
  }, [isPlaying, musicEnabled, isMuted, musicVolume, isExporting]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopActiveNarration();
      musicBoxRef.current?.stop();
      if (wordAudioRef.current) {
        wordAudioRef.current.pause();
      }
      if (lastExportUrl) {
        URL.revokeObjectURL(lastExportUrl);
      }
    };
  }, [stopActiveNarration, lastExportUrl]);

  // Keep live audio element volume/mute/rate updated without restarting clip
  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = isMuted;
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [isMuted, playbackRate]);

  // Prefetch next segment TTS clip silently so transitions stay seamless
  const prefetchSegment = useCallback(
    (index: number) => {
      if (!useAiVoice || index < 0 || index >= STORY_SEGMENTS.length) return;
      const seg = STORY_SEGMENTS[index];
      if (!getCachedTtsClip(seg.english, voice, seg.mode)) {
        void fetchTtsClip(seg.english, voice, seg.mode)
          .then((clip) => {
            setSpeechDurations((prev) => ({
              ...prev,
              [seg.id]: clip.duration,
            }));
          })
          .catch(() => {
            // Silent prefetch failure; real error displays if user plays that segment
          });
      }
    },
    [useAiVoice, voice]
  );

  // Core segment playback driver
  const playSegmentAt = useCallback(
    async (index: number, singleLineOnly = false) => {
      stopActiveNarration();
      const token = playTokenRef.current;
      const seg = STORY_SEGMENTS[index];
      if (!seg) return;

      setHasStarted(true);
      setActiveIndex(index);
      setSegmentElapsed(0);
      setAudioError(null);
      setIsPlaying(true);
      speechFinishedRef.current = false;

      const scheduleAdvance = (actualSpeechDur: number) => {
        if (playTokenRef.current !== token) return;
        speechFinishedRef.current = true;
        const waitMs = singleLineOnly ? 300 : Math.round(seg.pauseAfter * 1000);
        pauseTimerRef.current = window.setTimeout(() => {
          if (playTokenRef.current !== token) return;
          if (singleLineOnly) {
            setIsPlaying(false);
            setSegmentElapsed(actualSpeechDur);
            return;
          }
          if (index < STORY_SEGMENTS.length - 1) {
            void playSegmentAt(index + 1, false);
          } else {
            setIsPlaying(false);
            setSegmentElapsed(actualSpeechDur + seg.pauseAfter);
          }
        }, waitMs);
      };

      const startClockLoop = (speechDurGetter: () => number, initialOffset = 0) => {
        segmentStartWallRef.current = performance.now() - initialOffset * 1000;
        const tick = () => {
          if (playTokenRef.current !== token) return;
          const wallElapsed = (performance.now() - segmentStartWallRef.current) / 1000;
          const audio = audioElRef.current;
          const current =
            useAiVoice && audio && !audio.paused && !speechFinishedRef.current
              ? audio.currentTime / playbackRate
              : wallElapsed;
          const maxDur = speechDurGetter() + seg.pauseAfter;
          setSegmentElapsed(Math.min(maxDur, current));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      };

      // Prefetch upcoming line right away
      if (!singleLineOnly) {
        prefetchSegment(index + 1);
      }

      if (!useAiVoice) {
        const estSpeechDur = seg.estimatedDuration / playbackRate;
        startClockLoop(() => estSpeechDur);
        if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
          const utter = new SpeechSynthesisUtterance(seg.english);
          utter.lang = 'en-US';
          utter.rate = Math.max(0.65, Math.min(1.4, 0.92 * playbackRate));
          utter.volume = isMuted ? 0 : 1;
          utter.onend = () => {
            if (playTokenRef.current !== token) return;
            scheduleAdvance((performance.now() - segmentStartWallRef.current) / 1000);
          };
          utter.onerror = () => {
            if (playTokenRef.current !== token) return;
            scheduleAdvance(estSpeechDur);
          };
          window.speechSynthesis.speak(utter);
        } else {
          pauseTimerRef.current = globalThis.setTimeout(() => {
            scheduleAdvance(estSpeechDur);
          }, estSpeechDur * 1000) as unknown as number;
        }
        return;
      }

      // AI Narration via server-side Gemini 3.8 Flash Lite TTS
      const cached = getCachedTtsClip(seg.english, voice, seg.mode);
      if (!cached) {
        setIsLoadingAudio(true);
      }

      try {
        const clip = cached ?? (await fetchTtsClip(seg.english, voice, seg.mode));
        if (playTokenRef.current !== token) return;
        setIsLoadingAudio(false);

        setSpeechDurations((prev) => ({
          ...prev,
          [seg.id]: clip.duration,
        }));

        const effectiveSpeechDur = clip.duration / playbackRate;
        if (!audioElRef.current) {
          audioElRef.current = new Audio();
        }
        const audio = audioElRef.current;
        audio.src = clip.url;
        audio.playbackRate = playbackRate;
        audio.muted = isMuted;
        audio.currentTime = 0;

        audio.onended = () => {
          if (playTokenRef.current !== token) return;
          scheduleAdvance(effectiveSpeechDur);
        };
        audio.onerror = () => {
          if (playTokenRef.current !== token) return;
          setAudioError('Could not play generated narration clip.');
          setIsPlaying(false);
        };

        await audio.play();
        startClockLoop(() => effectiveSpeechDur);
      } catch (err) {
        if (playTokenRef.current !== token) return;
        setIsLoadingAudio(false);
        const message = err instanceof Error ? err.message : 'Unable to reach speech service.';
        setAudioError(message);
        setIsPlaying(false);
      }
    },
    [stopActiveNarration, useAiVoice, voice, playbackRate, isMuted, prefetchSegment]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopActiveNarration();
      setIsPlaying(false);
      return;
    }

    // If at the very end, restart from beginning
    const isAtEnd =
      activeIndex === STORY_SEGMENTS.length - 1 &&
      segmentElapsed >= activeFullDuration - 0.15;
    if (isAtEnd) {
      void playSegmentAt(0, false);
    } else {
      void playSegmentAt(activeIndex, false);
    }
  }, [isPlaying, stopActiveNarration, activeIndex, segmentElapsed, activeFullDuration, playSegmentAt]);

  const handlePrev = useCallback(() => {
    const target = Math.max(0, activeIndex - 1);
    if (isPlaying) {
      void playSegmentAt(target, false);
    } else {
      stopActiveNarration();
      setActiveIndex(target);
      setSegmentElapsed(0);
    }
  }, [activeIndex, isPlaying, playSegmentAt, stopActiveNarration]);

  const handleNext = useCallback(() => {
    const target = Math.min(STORY_SEGMENTS.length - 1, activeIndex + 1);
    if (isPlaying) {
      void playSegmentAt(target, false);
    } else {
      stopActiveNarration();
      setActiveIndex(target);
      setSegmentElapsed(0);
    }
  }, [activeIndex, isPlaying, playSegmentAt, stopActiveNarration]);

  const handleReplayLine = useCallback(() => {
    void playSegmentAt(activeIndex, true);
  }, [activeIndex, playSegmentAt]);

  const handleSeek = useCallback(
    (targetTime: number) => {
      let targetIdx = 0;
      for (let i = 0; i < sceneStartTimes.length; i++) {
        if (targetTime >= sceneStartTimes[i]) {
          targetIdx = i;
        }
      }
      if (isPlaying) {
        void playSegmentAt(targetIdx, false);
      } else {
        stopActiveNarration();
        setHasStarted(true);
        setActiveIndex(targetIdx);
        setSegmentElapsed(Math.max(0, targetTime - (sceneStartTimes[targetIdx] ?? 0)));
      }
    },
    [sceneStartTimes, isPlaying, playSegmentAt, stopActiveNarration]
  );

  // Pronounce individual vocabulary word
  const handlePronounceWord = useCallback(
    async (word: string) => {
      setSpeakingWord(word);
      try {
        if (useAiVoice) {
          const clip = await fetchTtsClip(word, voice, 'word');
          if (!wordAudioRef.current) {
            wordAudioRef.current = new Audio();
          }
          const audio = wordAudioRef.current;
          audio.src = clip.url;
          audio.muted = isMuted;
          audio.playbackRate = 0.95;
          audio.onended = () => setSpeakingWord((prev) => (prev === word ? null : prev));
          audio.onerror = () => setSpeakingWord(null);
          await audio.play();
        } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(word);
          utter.lang = 'en-US';
          utter.rate = 0.85;
          utter.onend = () => setSpeakingWord((prev) => (prev === word ? null : prev));
          utter.onerror = () => setSpeakingWord(null);
          window.speechSynthesis.speak(utter);
        } else {
          setSpeakingWord(null);
        }
      } catch {
        setSpeakingWord(null);
      }
    },
    [useAiVoice, voice, isMuted]
  );

  const handleJumpToSegmentId = useCallback(
    (segmentId: string) => {
      const idx = STORY_SEGMENTS.findIndex((s) => s.id === segmentId);
      if (idx !== -1) {
        const playerEl = document.getElementById('player');
        playerEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        void playSegmentAt(idx, true);
      }
    },
    [playSegmentAt]
  );

  // Keyboard shortcuts (ignored when focused on inputs/buttons/controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        handleReplayLine();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handlePrev, handleNext, handleReplayLine]);

  // Download Bilingual WebM Short Video
  const handleExportVideo = useCallback(async () => {
    stopActiveNarration();
    setIsPlaying(false);
    setExportError(null);
    setIsExporting(true);
    setExportProgress(2);
    setExportStage('Preparing export...');

    try {
      const result = await exportShortVideo({
        segments: STORY_SEGMENTS,
        voice,
        subtitleMode: subtitleMode === 'off' ? 'both' : subtitleMode,
        subtitlePlacement,
        includeMusic: musicEnabled,
        musicVolume,
        playbackRate,
        useAiVoice,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          setExportStage(stage);
        },
      });

      if (lastExportUrl) {
        URL.revokeObjectURL(lastExportUrl);
      }
      const url = triggerDownload(result.blob, result.filename);
      setLastExportUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video export failed.';
      setExportError(msg);
    } finally {
      setIsExporting(false);
    }
  }, [
    stopActiveNarration,
    voice,
    subtitleMode,
    subtitlePlacement,
    musicEnabled,
    musicVolume,
    playbackRate,
    useAiVoice,
    lastExportUrl,
  ]);

  const handleDownloadSrt = useCallback(() => {
    const content = buildBilingualSrt(STORY_SEGMENTS, speechDurations);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = triggerDownload(blob, 'a-christmas-wish-bilingual.srt');
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [speechDurations]);

  const handleDownloadScript = useCallback(() => {
    const content = buildPlainScriptText(STORY_SEGMENTS);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = triggerDownload(blob, 'a-christmas-wish-script.txt');
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  return (
    <div className="min-h-screen bg-[#12161f] text-[#f6f1e8] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#12161f]/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#player"
            className="font-display text-xl font-semibold tracking-[-0.02em] text-[#fffaf2] whitespace-nowrap shrink-0"
          >
            A Christmas Wish
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#b7b0a3]">
            <a href="#player" className="hover:text-[#fffaf2] transition-colors whitespace-nowrap shrink-0">
              Player
            </a>
            <a href="#script" className="hover:text-[#fffaf2] transition-colors whitespace-nowrap shrink-0">
              Script
            </a>
            <a href="#vocabulary" className="hover:text-[#fffaf2] transition-colors whitespace-nowrap shrink-0">
              Vocabulary
            </a>
            <a href="#export" className="hover:text-[#fffaf2] transition-colors whitespace-nowrap shrink-0">
              Export
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <a
              href="#export"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#c84b4b] hover:bg-[#b23e3e] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Download Video
            </a>
          </div>
        </div>
      </header>

      {/* Main Screening Room & Learning Deck */}
      <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-20 space-y-14 sm:space-y-16">
        {/* Dominant Focal Anchor: Bilingual Illustrated Video Player */}
        <section id="player" className="scroll-mt-20">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <p className="text-xs sm:text-sm text-[#a69f93]">
              Bilingual English–Chinese Short Story
              <span className="mx-2 text-[#5e5a54]">·</span>
              6 Illustrated Scenes
              <span className="mx-2 text-[#5e5a54]">·</span>
              <span className="font-zh">中英双语字幕</span>
            </p>
            <span className="text-xs text-[#8b8579] hidden sm:inline">
              Space to play · Arrow keys to switch lines · R to replay
            </span>
          </div>

          <VideoStage
            segments={STORY_SEGMENTS}
            activeSegment={activeSegment}
            activeIndex={activeIndex}
            segmentProgress={segmentProgress}
            speechProgress={speechProgress}
            isPlaying={isPlaying}
            isLoadingAudio={isLoadingAudio}
            audioError={audioError}
            currentTime={currentTime}
            totalDuration={totalDuration}
            subtitleMode={subtitleMode}
            subtitlePlacement={subtitlePlacement}
            playbackRate={playbackRate}
            isMuted={isMuted}
            musicEnabled={musicEnabled}
            hasStarted={hasStarted}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onReplayLine={handleReplayLine}
            onSeek={handleSeek}
            onSubtitleModeChange={setSubtitleMode}
            onPlaybackRateChange={setPlaybackRate}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onToggleMusic={() => setMusicEnabled((prev) => !prev)}
            onRetryAudio={() => {
              setAudioError(null);
              void playSegmentAt(activeIndex, false);
            }}
            onUseBrowserVoice={() => {
              setAudioError(null);
              setUseAiVoice(false);
              void playSegmentAt(activeIndex, false);
            }}
            sceneStartTimes={sceneStartTimes}
          />
        </section>

        {/* Clickable Bilingual Script */}
        <ScriptPanel
          segments={STORY_SEGMENTS}
          activeIndex={activeIndex}
          sceneStartTimes={sceneStartTimes}
          isPlaying={isPlaying}
          onSelectSegment={(idx) => void playSegmentAt(idx, false)}
          onReplaySegment={(idx) => void playSegmentAt(idx, true)}
        />

        {/* Key Vocabulary Practice */}
        <VocabularySection
          items={VOCABULARY_ITEMS}
          speakingWord={speakingWord}
          onPronounceWord={(word) => void handlePronounceWord(word)}
          onJumpToSegment={handleJumpToSegmentId}
        />

        {/* Audio Settings & Video Export */}
        <ExportSection
          voice={voice}
          onVoiceChange={(nextVoice) => {
            setVoice(nextVoice);
            setAudioError(null);
          }}
          useAiVoice={useAiVoice}
          onUseAiVoiceChange={(val) => {
            setUseAiVoice(val);
            setAudioError(null);
          }}
          subtitlePlacement={subtitlePlacement}
          onSubtitlePlacementChange={setSubtitlePlacement}
          musicEnabled={musicEnabled}
          onMusicEnabledChange={setMusicEnabled}
          musicVolume={musicVolume}
          onMusicVolumeChange={setMusicVolume}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportStage={exportStage}
          exportError={exportError}
          lastExportUrl={lastExportUrl}
          onExportVideo={() => void handleExportVideo()}
          onDownloadSrt={handleDownloadSrt}
          onDownloadScript={handleDownloadScript}
        />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-white/8 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1180px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#8b8579]">
          <span className="font-display text-sm text-[#c7c0b3]">
            A Christmas Wish · <span className="font-zh">一个圣诞愿望</span>
          </span>
          <div className="flex items-center gap-6">
            <a href="#player" className="hover:text-[#f6f1e8] transition-colors">
              Back to top
            </a>
            <button
              type="button"
              onClick={handleDownloadSrt}
              className="hover:text-[#f6f1e8] transition-colors"
            >
              Download SRT
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
