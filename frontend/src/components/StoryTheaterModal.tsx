import { BookOpen, Clapperboard, Film, Play, Sparkles, X } from 'lucide-react'
import { STORY_THEATER_CATALOG, type TheaterEpisodeKind } from '../data/visualNovelScripts'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  open: boolean
  onClose: () => void
  onPlayFullSequence: () => void
  onSelectEpisode: (episode: TheaterEpisodeKind) => void
}

export function StoryTheaterModal({ open, onClose, onPlayFullSequence, onSelectEpisode }: Props) {
  if (!open) return null

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[98]"
      staggerMs={42}
      panelClassName="theme-adaptive-modal w-full max-w-lg rounded-t-[24px] md:rounded-[24px] bg-[#091220] border border-[#e6c36a]/35 text-slate-100 shadow-[0_32px_90px_rgba(0,0,0,0.88)] overflow-hidden flex flex-col max-h-[calc(var(--vh,1vh)*88)] safe-bottom"
    >
      {(requestClose) => (
        <>
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 bg-gradient-to-r from-[#0e1b2c] via-[#131829] to-[#201911] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.18em] text-[#e6c36a] uppercase">
              <Clapperboard className="w-3.5 h-3.5" />
              AXIOM CODEX THEATER
            </div>
            <h3 className="text-base font-extrabold font-display text-white">
              万象剧情放映厅
            </h3>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {/* One-Tap Full Showcase CTA (Ideal for Judges & First-Time Players) */}
          <button
            data-anime-stagger
            type="button"
            onClick={() => {
              requestClose()
              onPlayFullSequence()
            }}
            className="w-full rounded-[16px] p-3.5 bg-gradient-to-r from-[#0fb5c8]/25 via-[#18253c]/90 to-[#c9a24a]/28 border border-[#e6c36a]/45 hover:border-[#3fe0ee] text-left transition cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#e6c36a]/20 border border-[#e6c36a]/40 text-[10px] font-bold text-[#f3dc98]">
                  <Sparkles className="w-3 h-3" />
                  推荐 · 完整叙事连播
                </div>
                <div className="text-sm font-extrabold font-display text-white">
                  序章动画 → 角色剧情对话 → 结局合陆动画
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  从暴雨断桥到九陆金缮重聚与未知远境解锁，一次看完《万象裂陆》完整三段式演出。
                </p>
              </div>
              <div className="w-10 h-10 rounded-full order-cta flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                <Play className="w-4 h-4 ml-0.5" />
              </div>
            </div>
          </button>

          {/* Episode List */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-400 px-0.5">
              或自选任意篇章点播
            </div>
            {STORY_THEATER_CATALOG.map((item) => {
              const isFilm = item.formatTag === '电影动画'
              return (
                <button
                  key={item.id}
                  data-anime-stagger
                  type="button"
                  onClick={() => {
                    requestClose()
                    onSelectEpisode(item.id)
                  }}
                  className="w-full rounded-[14px] p-2.5 bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-[#3fe0ee]/45 flex items-center gap-3 text-left transition cursor-pointer"
                >
                  <div className="relative w-20 h-12 rounded-[9px] overflow-hidden border border-white/15 shrink-0 bg-black">
                    <img src={item.thumb} alt={item.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      {isFilm ? (
                        <Film className="w-4 h-4 text-[#f3dc98]" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-[#7be9f5]" />
                      )}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums">{item.order}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                          isFilm
                            ? 'bg-[#e6c36a]/20 text-[#f3dc98] border border-[#e6c36a]/30'
                            : 'bg-[#0fb5c8]/20 text-[#7be9f5] border border-[#3fe0ee]/30'
                        }`}
                      >
                        {item.formatTag}
                      </span>
                      <span className="text-[10px] text-slate-400 ml-auto">{item.duration}</span>
                    </div>
                    <div className="text-xs font-bold font-display text-white truncate">
                      {item.title}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
