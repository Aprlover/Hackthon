import { Clapperboard, Compass, Play, Sparkles, X } from 'lucide-react'
import { AXIOMVERSE_DOMAINS } from '../data/axiomverseDomains'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  selectedWorldIds: string[]
  customSubjectName?: string
  onPlayPrologue: () => void
  onSkipToMap: () => void
}

/**
 * Progressive Narrative Entry Card shown ONCE right after first-launch subject selection.
 * Honors Play-First UX: gives a high-ceremony 1-tap entrance to the 25s Prologue Cinema + Galgame,
 * while also allowing zero-friction instant jump into the Shattered Continent map.
 */
export function PrologueInvitationModal({
  selectedWorldIds,
  customSubjectName,
  onPlayPrologue,
  onSkipToMap,
}: Props) {
  const chosenNames = AXIOMVERSE_DOMAINS.filter((d) => selectedWorldIds.includes(d.worldId))
    .map((d) => d.subject)
    .slice(0, 4)
  const extraCount = Math.max(0, selectedWorldIds.length - chosenNames.length)
  const summaryLabel =
    chosenNames.join(' · ') +
    (extraCount > 0 ? ` 等 ${selectedWorldIds.length} 邦` : '') +
    (customSubjectName ? ` + ${customSubjectName}` : '')

  return (
    <AnimatedModal
      onClose={onSkipToMap}
      zIndexClass="z-[95]"
      sheetOnMobile={false}
      staggerMs={50}
      panelClassName="theme-adaptive-modal obsidian-glass w-full max-w-md rounded-[24px] overflow-hidden border border-[#e6c36a]/42 shadow-[0_32px_90px_rgba(0,0,0,0.88)]"
    >
      {(requestClose) => (
        <div className="relative">
          {/* Cinematic Prologue Hero Still */}
          <div className="relative h-48 overflow-hidden border-b border-white/10">
            <img
              src="/assets/cinema/p01_codex_rift.jpg"
              alt="《九盏不该亮起的灯》序章预览"
              className="w-full h-full object-cover scale-105"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(4, 9, 18, 0.35) 0%, rgba(6, 13, 24, 0.72) 60%, rgba(7, 14, 25, 0.99) 100%)',
              }}
            />

            {/* Anime.js Drawn Astrolabe Overlay */}
            <svg
              viewBox="0 0 400 192"
              className="pointer-events-none absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <circle
                data-anime-draw
                cx="336"
                cy="42"
                r="62"
                fill="none"
                stroke="#3fe0ee"
                strokeOpacity="0.32"
                strokeWidth="1"
              />
              <circle
                data-anime-draw
                cx="336"
                cy="42"
                r="42"
                fill="none"
                stroke="#e6c36a"
                strokeOpacity="0.45"
                strokeWidth="0.9"
                strokeDasharray="4 4"
              />
            </svg>

            <button
              type="button"
              onClick={requestClose}
              aria-label="跳过序章直接进入裂陆"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="absolute bottom-3.5 left-4 right-4 space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e6c36a]/20 border border-[#e6c36a]/45 text-[10px] font-bold tracking-[0.16em] text-[#fef3c7] uppercase">
                <Clapperboard className="w-3 h-3 text-[#e6c36a]" />
                PROLOGUE · 25s 剧场版序章
              </div>
              <h2 className="text-[19px] font-black font-display text-white leading-tight drop-shadow">
                《九盏不该亮起的灯》
              </h2>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div
              data-anime-stagger
              className="rounded-[13px] px-3.5 py-2.5 border border-cyan-400/25 bg-cyan-500/8 flex items-center gap-2 text-[11px]"
            >
              <Compass className="w-4 h-4 text-[#3fe0ee] shrink-0" />
              <div className="min-w-0 text-slate-200">
                已为你的版图点亮：<strong className="text-white">{summaryLabel || '数学'}</strong>
              </div>
            </div>

            <p data-anime-stagger className="text-xs text-slate-300 leading-relaxed">
              灾变将古大陆撕成九座邦国，旧系统却用虚假的绿灯遮盖每一处断桥与漏洞。
              启封 25 秒世界观序章，见证「汐」与守桥人岑舟在暴雨断桥上的初遇——也可随时跳过，先直接开始学习。
            </p>

            <div data-anime-stagger className="space-y-2 pt-0.5">
              <button
                type="button"
                onClick={onPlayPrologue}
                className="w-full h-11 px-3 rounded-[13px] order-cta font-display text-[13.5px] font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>启封序章 · 观看世界观动画 (25s)</span>
              </button>

              <button
                type="button"
                onClick={requestClose}
                className="w-full h-10 px-3 rounded-[12px] bg-white/6 hover:bg-white/12 border border-white/12 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#e6c36a] shrink-0" />
                <span>暂不观看，直接踏入万象裂陆</span>
              </button>

              <p className="text-center text-[10.5px] text-slate-400 pt-0.5">
                随时可在顶部「剧情」重温序章与全章动画
              </p>
            </div>
          </div>
        </div>
      )}
    </AnimatedModal>
  )
}
