import { BookOpen, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { BattleMode, BattleState, ProblemType, WrongNotebookItem } from '../types'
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
 * Standalone study browsing now lives natively inside the "资料" tab.
 */
export function MicroTextbookModal({
  initialTopic = 'derivative',
  mode = 'challenge',
  wrongNotebook = [],
  onClose,
  onStartBattle,
}: Props) {
  const [topic, setTopic] = useState<ProblemType>(initialTopic)

  const content = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-3xl max-h-[90dvh] ui-surface rounded-t-2xl md:rounded-2xl p-4 md:p-5 flex flex-col gap-3 overflow-hidden shadow-2xl safe-bottom"
      >
        <div className="shrink-0 pb-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm md:text-base font-bold ui-text-primary truncate">原创微教材与双通道微课</h2>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5 truncate">
              100% 原创编写 · 倒计时已自动暂停
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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
          onCloseAction={onClose}
          compact
        />
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content
}
