import { BookOpen, X } from 'lucide-react'
import { useState } from 'react'
import type { BattleMode, BattleState, ProblemType, WrongNotebookItem } from '../types'
import { AnimatedModal } from './AnimatedModal'
import { MicroTextbookContent } from './MicroTextbookContent'

interface Props {
  initialTopic?: ProblemType
  mode?: BattleMode
  wrongNotebook?: WrongNotebookItem[]
  onClose: () => void
  onStartBattle?: (battle: BattleState) => void
}

/**
 * First-aid modal wrapper used inside BattleArenaView (pauses countdown while reviewing).
 * Powered by AnimatedModal for consistent Anime.js spring transitions and Escape dismissal.
 */
export function MicroTextbookModal({
  initialTopic = 'derivative',
  mode = 'challenge',
  wrongNotebook = [],
  onClose,
  onStartBattle,
}: Props) {
  const [topic, setTopic] = useState<ProblemType>(initialTopic)

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[85]"
      staggerMs={32}
      panelClassName="w-full md:max-w-3xl max-h-[calc(var(--vh,1vh)*90)] ui-surface rounded-t-[24px] md:rounded-[24px] border border-[var(--codex-line)] p-4 md:p-5 flex flex-col gap-3 overflow-hidden shadow-2xl safe-bottom"
    >
      {(requestClose) => (
        <>
          <div
            data-anime-stagger
            className="shrink-0 pb-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <h2 className="text-sm md:text-base font-bold font-display ui-text-primary truncate">
                  原创微教材与双通道微课
                </h2>
              </div>
              <p className="text-[11px] ui-text-muted mt-0.5 truncate">
                100% 原创编写 · 倒计时已自动暂停
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
              title="关闭微教材"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <MicroTextbookContent
            topic={topic}
            onTopicChange={setTopic}
            mode={mode}
            wrongNotebook={wrongNotebook}
            onStartBattle={onStartBattle}
            onCloseAction={requestClose}
            compact
          />
        </>
      )}
    </AnimatedModal>
  )
}
