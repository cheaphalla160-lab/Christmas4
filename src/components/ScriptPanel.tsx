import { Play, RotateCcw } from 'lucide-react';
import type { StorySegment } from '../data/story';
import { formatClockTime } from '../lib/audio';

interface ScriptPanelProps {
  segments: StorySegment[];
  activeIndex: number;
  sceneStartTimes: number[];
  isPlaying: boolean;
  onSelectSegment: (index: number) => void;
  onReplaySegment: (index: number) => void;
}

export function ScriptPanel({
  segments,
  activeIndex,
  sceneStartTimes,
  isPlaying,
  onSelectSegment,
  onReplaySegment,
}: ScriptPanelProps) {
  return (
    <section id="script" className="scroll-mt-20">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#f8f3ea] tracking-[-0.015em]">
            Story Script
          </h2>
          <p className="text-sm text-[#a69f93] mt-1">
            Click any sentence to jump directly to that scene and practice shadowing.
          </p>
        </div>
        <span className="text-xs text-[#8b8579] tabular-nums whitespace-nowrap shrink-0">
          {segments.length} lines · English & 中文
        </span>
      </div>

      <div className="divide-y divide-white/8">
        {segments.map((seg, i) => {
          const isActive = i === activeIndex;
          const startTime = sceneStartTimes[i] ?? 0;

          return (
            <div
              key={seg.id}
              onClick={() => onSelectSegment(i)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSegment(i);
                }
              }}
              className={`group flex items-start gap-4 sm:gap-6 py-4 px-3 -mx-3 rounded-lg transition-colors cursor-pointer ${
                isActive ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
              }`}
            >
              {/* Timestamp & editorial index */}
              <div className="w-16 shrink-0 pt-0.5 flex flex-col gap-0.5">
                <span
                  className={`text-xs font-medium tabular-nums ${
                    isActive ? 'text-[#e7cf9a]' : 'text-[#8b8579] group-hover:text-[#b7b0a3]'
                  }`}
                >
                  {formatClockTime(startTime)}
                </span>
                <span className="text-[11px] text-[#726d64] whitespace-nowrap">
                  {seg.sceneLabel}
                </span>
              </div>

              {/* Bilingual text */}
              <div className="flex-1 min-w-0">
                <p
                  className={`text-[15px] sm:text-base leading-relaxed transition-colors ${
                    isActive ? 'text-[#fffaf2] font-semibold' : 'text-[#e4ddd0] font-medium'
                  }`}
                >
                  {seg.english}
                </p>
                <p className="font-zh text-sm text-[#a69f93] mt-1 leading-relaxed">
                  {seg.chinese}
                </p>
              </div>

              {/* Single-line replay / play affordance */}
              <div className="shrink-0 pt-0.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReplaySegment(i);
                  }}
                  aria-label={`Play line ${i + 1}: ${seg.english}`}
                  className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
                    isActive && isPlaying
                      ? 'text-[#e7cf9a] bg-[#e7cf9a]/12 hover:bg-[#e7cf9a]/20'
                      : 'text-[#8b8579] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {isActive ? (
                    <RotateCcw className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
