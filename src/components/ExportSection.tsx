import { Download, FileText, Subtitles, Video } from 'lucide-react';
import { VOICE_OPTIONS } from '../data/story';
import type { SubtitlePlacement } from '../lib/videoExporter';

interface ExportSectionProps {
  voice: string;
  onVoiceChange: (voice: string) => void;
  useAiVoice: boolean;
  onUseAiVoiceChange: (useAi: boolean) => void;
  subtitlePlacement: SubtitlePlacement;
  onSubtitlePlacementChange: (placement: SubtitlePlacement) => void;
  musicEnabled: boolean;
  onMusicEnabledChange: (enabled: boolean) => void;
  musicVolume: number;
  onMusicVolumeChange: (vol: number) => void;
  isExporting: boolean;
  exportProgress: number;
  exportStage: string;
  exportError: string | null;
  lastExportUrl: string | null;
  onExportVideo: () => void;
  onDownloadSrt: () => void;
  onDownloadScript: () => void;
}

export function ExportSection({
  voice,
  onVoiceChange,
  useAiVoice,
  onUseAiVoiceChange,
  subtitlePlacement,
  onSubtitlePlacementChange,
  musicEnabled,
  onMusicEnabledChange,
  musicVolume,
  onMusicVolumeChange,
  isExporting,
  exportProgress,
  exportStage,
  exportError,
  lastExportUrl,
  onExportVideo,
  onDownloadSrt,
  onDownloadScript,
}: ExportSectionProps) {
  return (
    <section id="export" className="scroll-mt-20">
      <div className="pb-4 border-b border-white/10">
        <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#f8f3ea] tracking-[-0.015em]">
          Audio Settings & Video Export
        </h2>
        <p className="text-sm text-[#a69f93] mt-1">
          Adjust narration voice, subtitle layout, or download the finished bilingual short video and subtitles.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-6">
        {/* Left: Audio & Subtitle Configuration */}
        <div className="lg:col-span-7 space-y-6">
          {/* Voice Source */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-white/8">
            <div>
              <h3 className="text-sm font-semibold text-[#f8f3ea]">Narration Engine</h3>
              <p className="text-xs text-[#9c9589] mt-0.5">
                Use studio-quality AI narration or instant offline browser speech.
              </p>
            </div>
            <div className="flex items-center p-0.5 rounded-md bg-[#11151d] border border-white/8 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => onUseAiVoiceChange(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                  useAiVoice
                    ? 'bg-[#2a3345] text-[#f8f3ea]'
                    : 'text-[#9d978c] hover:text-[#e6dfd3]'
                }`}
              >
                AI Voice
              </button>
              <button
                type="button"
                onClick={() => onUseAiVoiceChange(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                  !useAiVoice
                    ? 'bg-[#2a3345] text-[#f8f3ea]'
                    : 'text-[#9d978c] hover:text-[#e6dfd3]'
                }`}
              >
                Browser Voice
              </button>
            </div>
          </div>

          {/* Storyteller Voice Selection */}
          {useAiVoice && (
            <div className="pb-5 border-b border-white/8">
              <h3 className="text-sm font-semibold text-[#f8f3ea] mb-3">Storyteller Voice</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {VOICE_OPTIONS.map((opt) => {
                  const selected = voice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onVoiceChange(opt.id)}
                      className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-[#242c3c] border-[#e7cf9a]/60 text-[#fffaf2]'
                          : 'bg-white/[0.02] border-white/8 text-[#c7c0b3] hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{opt.label}</span>
                      <span className="block text-[11px] text-[#9c9589] mt-0.5 leading-snug">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtitle Placement */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-white/8">
            <div>
              <h3 className="text-sm font-semibold text-[#f8f3ea]">Subtitle Position</h3>
              <p className="text-xs text-[#9c9589] mt-0.5">
                Show English and Chinese subtitles below the video frame or overlaid inside it.
              </p>
            </div>
            <div className="flex items-center p-0.5 rounded-md bg-[#11151d] border border-white/8 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => onSubtitlePlacementChange('below')}
                className={`px-3 py-1.5 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                  subtitlePlacement === 'below'
                    ? 'bg-[#2a3345] text-[#f8f3ea]'
                    : 'text-[#9d978c] hover:text-[#e6dfd3]'
                }`}
              >
                Below Video
              </button>
              <button
                type="button"
                onClick={() => onSubtitlePlacementChange('overlay')}
                className={`px-3 py-1.5 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                  subtitlePlacement === 'overlay'
                    ? 'bg-[#2a3345] text-[#f8f3ea]'
                    : 'text-[#9d978c] hover:text-[#e6dfd3]'
                }`}
              >
                Inside Video
              </button>
            </div>
          </div>

          {/* Music Box Volume */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#f8f3ea]">Background Music Box</h3>
              <p className="text-xs text-[#9c9589] mt-0.5">
                Soft synthesized winter chime melody during playback and video export.
              </p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => onMusicEnabledChange(!musicEnabled)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors ${
                  musicEnabled
                    ? 'bg-[#e7cf9a]/14 border-[#e7cf9a]/40 text-[#f3dca6]'
                    : 'bg-white/[0.02] border-white/10 text-[#9c9589] hover:text-white'
                }`}
              >
                {musicEnabled ? 'On' : 'Off'}
              </button>
              <label className="flex items-center gap-2 text-xs text-[#a69f93] tabular-nums">
                <input
                  type="range"
                  min={0.02}
                  max={0.35}
                  step={0.01}
                  value={musicVolume}
                  disabled={!musicEnabled}
                  onChange={(e) => onMusicVolumeChange(Number(e.target.value))}
                  aria-label="Music box volume"
                  className="video-range w-24 disabled:opacity-35"
                />
                <span className="w-8 text-right">{Math.round((musicVolume / 0.35) * 100)}%</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Download Actions */}
        <div className="lg:col-span-5 bg-[#1a202c] border border-white/8 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="text-base font-semibold text-[#f8f3ea]">
              Save Lesson Files
            </h3>
            <p className="text-sm text-[#a69f93] mt-1.5 leading-relaxed">
              Export a 1280×720 animated short video with burned-in English and Chinese subtitles, narration, and optional music box audio.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={onExportVideo}
              disabled={isExporting}
              className="w-full px-5 py-3 rounded-lg bg-[#c84b4b] hover:bg-[#b23e3e] disabled:opacity-60 disabled:cursor-wait text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              {isExporting ? `Exporting Video (${exportProgress}%)` : 'Download Short Video (.webm)'}
            </button>

            {isExporting && (
              <div className="space-y-1.5">
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#e7cf9a] transition-[width] duration-200"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
                <p className="text-xs text-[#b7b0a3]">{exportStage}</p>
              </div>
            )}

            {exportError && (
              <p className="text-xs text-[#f2a6a6]">{exportError}</p>
            )}

            {!isExporting && lastExportUrl && (
              <a
                href={lastExportUrl}
                download="a-christmas-wish-bilingual.webm"
                className="flex items-center justify-center gap-2 text-xs text-[#e7cf9a] hover:text-[#fff3d1] underline underline-offset-4"
              >
                <Download className="w-3.5 h-3.5" />
                Save last exported video again
              </a>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={onDownloadSrt}
                className="px-3.5 py-2.5 rounded-lg border border-white/12 bg-white/[0.02] hover:bg-white/[0.06] text-[#e6dfd3] text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Subtitles className="w-3.5 h-3.5" />
                Subtitles (.srt)
              </button>
              <button
                type="button"
                onClick={onDownloadScript}
                className="px-3.5 py-2.5 rounded-lg border border-white/12 bg-white/[0.02] hover:bg-white/[0.06] text-[#e6dfd3] text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Script (.txt)
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
