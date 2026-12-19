import { Award, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  subscribeAchievementReset,
  subscribeAchievementUnlocks,
  type AchievementDef,
  type AchievementTier,
} from '../../utils/achievementStore'
import { gameSfx } from '../../utils/miniGameAudio'

interface Props {
  /** Defer displaying & chiming queued achievement toasts while onboarding or story overlays are active */
  suppressed?: boolean
}

const TIER_STYLE: Record<AchievementTier, { label: string; border: string; bg: string; badge: string }> = {
  bronze: {
    label: '青铜勋章',
    border: 'rgba(217, 119, 6, 0.55)',
    bg: 'linear-gradient(135deg, rgba(28, 19, 10, 0.96), rgba(45, 29, 14, 0.96))',
    badge: '#f59e0b',
  },
  silver: {
    label: '白银勋章',
    border: 'rgba(56, 189, 248, 0.6)',
    bg: 'linear-gradient(135deg, rgba(9, 20, 34, 0.96), rgba(14, 34, 54, 0.96))',
    badge: '#38bdf8',
  },
  gold: {
    label: '典金勋章',
    border: 'rgba(230, 195, 106, 0.75)',
    bg: 'linear-gradient(135deg, rgba(29, 23, 8, 0.96), rgba(50, 38, 12, 0.96))',
    badge: '#e6c36a',
  },
  legendary: {
    label: '万象传奇',
    border: 'rgba(192, 132, 252, 0.8)',
    bg: 'linear-gradient(135deg, rgba(26, 12, 42, 0.96), rgba(15, 28, 52, 0.96))',
    badge: '#c084fc',
  },
}

export function AchievementToast({ suppressed = false }: Props) {
  const [queue, setQueue] = useState<AchievementDef[]>([])
  const chimedIdsRef = useRef<Set<string>>(new Set())
  const active = queue[0] || null

  useEffect(() => {
    const unsubUnlock = subscribeAchievementUnlocks((badge) => {
      chimedIdsRef.current.delete(badge.id)
      setQueue((prev) => (prev.some((b) => b.id === badge.id) ? prev : [...prev, badge]))
    })
    const unsubReset = subscribeAchievementReset(() => {
      chimedIdsRef.current.clear()
      setQueue([])
    })
    return () => {
      unsubUnlock()
      unsubReset()
    }
  }, [])

  useEffect(() => {
    if (suppressed || !active) return
    if (!chimedIdsRef.current.has(active.id)) {
      chimedIdsRef.current.add(active.id)
      if (active.tier === 'gold' || active.tier === 'legendary') {
        gameSfx.playVictory()
      } else {
        gameSfx.playStepClear()
      }
    }
    const timer = window.setTimeout(() => {
      setQueue((prev) => prev.slice(1))
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [active, suppressed])

  if (suppressed || !active) return null
  const st = TIER_STYLE[active.tier]

  const toastNode = (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(94px_+_env(safe-area-inset-bottom,0px))] inset-x-3 md:inset-x-auto md:bottom-6 md:right-5 z-[120] flex justify-center md:justify-end pointer-events-none"
    >
      <div
        key={active.id}
        className="pointer-events-auto animate-dialogue-rise w-full max-w-[348px] rounded-[15px] px-3 py-2 shadow-2xl border backdrop-blur-md flex items-center gap-2.5"
        style={{ background: st.bg, borderColor: st.border }}
      >
        <div
          className="w-9 h-9 rounded-[11px] flex items-center justify-center text-base font-black shrink-0 shadow-md"
          style={{
            background: `${st.badge}25`,
            border: `1.5px solid ${st.badge}`,
            color: st.badge,
          }}
        >
          {active.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold leading-tight" style={{ color: st.badge }}>
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>成就解锁 · {st.label}</span>
          </div>
          <div className="text-xs font-bold text-white truncate mt-0.5 leading-snug">{active.name}</div>
          <div className="text-[10.5px] text-slate-200 truncate flex items-center gap-1 leading-snug">
            <Award className="w-3 h-3 shrink-0" style={{ color: st.badge }} />
            <span>获得称号「{active.titleReward}」</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setQueue((prev) => prev.slice(1))}
          aria-label="关闭成就通知"
          className="p-1 rounded-full text-slate-400 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(toastNode, document.body) : toastNode
}
