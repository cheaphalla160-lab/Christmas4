import { Volume2 } from 'lucide-react';
import type { VocabularyItem } from '../data/story';

interface VocabularySectionProps {
  items: VocabularyItem[];
  speakingWord: string | null;
  onPronounceWord: (word: string) => void;
  onJumpToSegment: (segmentId: string) => void;
}

export function VocabularySection({
  items,
  speakingWord,
  onPronounceWord,
  onJumpToSegment,
}: VocabularySectionProps) {
  return (
    <section id="vocabulary" className="scroll-mt-20">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#f8f3ea] tracking-[-0.015em]">
            Key Vocabulary
          </h2>
          <p className="text-sm text-[#a69f93] mt-1">
            Tap any word to hear clear pronunciation or jump to where it appears in the story.
          </p>
        </div>
        <span className="text-xs text-[#8b8579] tabular-nums whitespace-nowrap shrink-0">
          {items.length} words
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 divide-y md:divide-y-0 divide-white/8 mt-2">
        {items.map((item) => {
          const isSpeaking = speakingWord === item.word;
          return (
            <div
              key={item.word}
              className="py-5 md:border-b md:border-white/8 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h3 className="text-lg font-semibold text-[#f8f3ea]">
                      {item.word}
                    </h3>
                    <span className="text-xs text-[#9c9589] font-normal">
                      {item.phonetic}
                    </span>
                    <span className="text-xs text-[#797368]">·</span>
                    <span className="text-xs text-[#9c9589]">
                      {item.partOfSpeech}
                    </span>
                  </div>
                  <p className="font-zh text-[15px] text-[#e7cf9a] mt-1 font-medium">
                    {item.chinese}
                  </p>
                  <p className="text-sm text-[#a69f93] mt-1 leading-relaxed">
                    {item.note}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onPronounceWord(item.word)}
                  aria-label={`Pronounce ${item.word}`}
                  className={`w-10 h-10 shrink-0 rounded-md flex items-center justify-center border transition-colors ${
                    isSpeaking
                      ? 'bg-[#c84b4b] border-[#c84b4b] text-white'
                      : 'border-white/12 text-[#d8d0c1] hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => onJumpToSegment(item.segmentId)}
                  className="text-xs text-[#a69f93] hover:text-[#f8f3ea] underline underline-offset-4 decoration-white/20 hover:decoration-white/60 transition-colors"
                >
                  Hear in story
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
