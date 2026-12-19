import { Sparkles } from 'lucide-react'
import { AnimatedModal } from './AnimatedModal'
import { useEffect, useState } from 'react'
import { api } from '../api'
import type { FailureComicPack } from '../types'
import { soundEngine } from '../utils/soundEngine'

interface Props {
  battleId: string
  episodeTitle: string
  missedTopics: string[]
  initialComicPack?: FailureComicPack | null
  onDone: () => void
}

const ACCENTS = [
  'border-rose-500/70',
  'border-amber-400/70',
  'border-cyan-400/70',
  'border-emerald-400/70',
]

/**
 * 4-Panel Click-to-Advance Story-Aware Failure Comic.
 * Consumes comic panels pre-generated in advance from the current battle's StoryPack & missedTopics
 * via GPT/OpenAI image API (when IMAGE_API_KEY is configured), or instant story-scripted Axiom panels offline.
 */
export function FailureComicModal({ battleId, episodeTitle, missedTopics, initialComicPack, onDone }: Props) {
  const [revealedCount, setRevealedCount] = useState(1)
  const [comicPack, setComicPack] = useState<FailureComicPack | null>(initialComicPack || null)

  // Fetch / poll pre-generated story comic so AI-generated frames appear seamlessly when ready
  useEffect(() => {
    let active = true
    let pollTimer: number | undefined

    const loadComic = async () => {
      try {
        const pack = await api.getFailureComic(battleId)
        if (!active) return
        setComicPack(pack)
        if (pack.status === 'generating') {
          pollTimer = window.setTimeout(() => void loadComic(), 2500)
        }
      } catch {
        // fallback panels rendered cleanly below
      }
    }

    if (!initialComicPack || initialComicPack.status === 'generating') {
      void loadComic()
    }
    return () => {
      active = false
      if (pollTimer) clearTimeout(pollTimer)
    }
  }, [battleId, initialComicPack])

  const topicStr = missedTopics.length > 0 ? missedTopics.join('、') : '关键推导节点'

  const panels =
    comicPack?.panels && comicPack.panels.length === 4
      ? comicPack.panels
      : [
          {
            panelIndex: 1,
            caption: '第一格 · 阿克西姆枢纽停转',
            speaker: '铁笼谬误君主',
            bubble: `「在『${episodeTitle}』中护盾耗尽了——今晚的谬误，暂时守住了这片棋盘。」`,
            imageUrl: '/assets/comic_fail_1.jpg',
            promptSummary: '',
            source: 'preset_fallback' as const,
          },
          {
            panelIndex: 2,
            caption: '第二格 · 定位失手节点',
            speaker: '秩序修复者',
            bubble: `「可恶……主要是在【${topicStr}】这里被陷阱带偏了节奏！」`,
            imageUrl: '/assets/comic_fail_2.jpg',
            promptSummary: '',
            source: 'preset_fallback' as const,
          },
          {
            panelIndex: 3,
            caption: '第三格 · 残局红印入本',
            speaker: '阿克西姆档案库',
            bubble: '「失误点已全部打上【残局红印】归档——别慌，SymPy 完整验算解析依然全部解锁！」',
            imageUrl: '/assets/comic_fail_3.jpg',
            promptSummary: '',
            source: 'preset_fallback' as const,
          },
          {
            panelIndex: 4,
            caption: '第四格 · 重握白棋再战',
            speaker: '秩序修复者',
            bubble: '「看懂推导步骤，下一局无伤把这些红印一个个全部洗掉！」',
            imageUrl: '/assets/comic_fail_4.jpg',
            promptSummary: '',
            source: 'preset_fallback' as const,
          },
        ]

  const advance = () => {
    if (revealedCount < 4) {
      soundEngine.playComicPop()
      setRevealedCount((c) => c + 1)
    }
  }

  return (
    <AnimatedModal onClose={onDone} onBackdropAction={advance} zIndexClass="z-50" sheetOnMobile={false}
      backdropClassName="bg-black/92" panelClassName="force-dark w-full max-w-3xl space-y-4 my-auto select-none">
      {(requestClose) => (
        <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-rose-300 text-xs font-semibold">
                挑战失守 · 失败漫画 ({revealedCount}/4)
              </span>
              {comicPack?.source === 'ai_generated' ? (
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-[11px] flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> {comicPack.modelUsed} 按剧情提前生图完成
                </span>
              ) : comicPack?.status === 'generating' ? (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] animate-pulse">
                  ⏳ 正在后台调用 {comicPack.modelUsed} 按剧情生图...
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 text-[11px]">
                  剧情定制分镜（配置 IMAGE_API_KEY 自动启用 GPT 提前生图）
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white mt-1">
              《{comicPack?.episodeTitle || episodeTitle}》战报 · 点击画面翻开下一格
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            跳过漫画
          </button>
        </div>

        {/* 2x2 Comic Grid revealing one panel per click */}
        <div onClick={advance} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 cursor-pointer">
          {panels.slice(0, revealedCount).map((p, idx) => (
            <div
              key={p.panelIndex}
              className={`animate-comic-pop relative rounded-xl overflow-hidden border-2 ${ACCENTS[idx % ACCENTS.length]} bg-slate-950 min-h-[210px] flex flex-col justify-between p-3.5 shadow-xl`}
            >
              <img
                src={p.imageUrl}
                alt={p.caption}
                className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none animate-ken-burns"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/55 pointer-events-none" />
              <div className="absolute inset-0 halftone-bg opacity-20 pointer-events-none" />

              <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-200">
                <span className="px-2 py-0.5 rounded bg-black/80 border border-white/15 font-medium">{p.caption}</span>
                <span className="font-mono text-amber-300 font-bold bg-black/75 px-1.5 py-0.5 rounded">#{p.panelIndex}</span>
              </div>

              {/* Dynamic comic speech bubble injecting real story & mistake context */}
              <div className="relative z-10 mt-14 rounded-xl bg-white text-slate-950 px-3.5 py-2.5 shadow-[4px_4px_0_#000000] border-2 border-black">
                <div className="text-[11px] font-black text-rose-700 mb-0.5">{p.speaker}</div>
                <div className="text-xs sm:text-sm font-semibold leading-snug">{p.bubble}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          {revealedCount < 4 ? (
            <button
              type="button"
              onClick={advance}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm cursor-pointer transition"
            >
              点击弹出第 {revealedCount + 1} 格漫画 &gt;&gt;
            </button>
          ) : (
            <button
              type="button"
              onClick={requestClose}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-bold text-sm cursor-pointer transition"
            >
              进入结算页 · 查看 SymPy 验算解析与红印错题本
            </button>
          )}
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
