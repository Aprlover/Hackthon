import { animate, spring, stagger } from 'animejs'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  Gamepad2,
  GraduationCap,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../utils/animeMotion'
import { AnimatedModal } from './AnimatedModal'

export const ONBOARDING_TOUR_KEY = 'axiom_guide_tour_v1'

export function hasSeenOnboardingTour(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_TOUR_KEY) === '1'
  } catch {
    return true
  }
}

export function markOnboardingTourSeen(): void {
  try {
    window.localStorage.setItem(ONBOARDING_TOUR_KEY, '1')
  } catch {
    // ignore storage restrictions
  }
}

interface TourStep {
  badge: string
  title: string
  subtitle: string
  locationHint: string
  accent: string
  icon: typeof Compass
  highlights: { label: string; detail: string }[]
  quickAction?: { id: 'upload' | 'library' | 'forge' | 'teacher'; label: string }
}

const TOUR_STEPS: TourStep[] = [
  {
    badge: 'STEP 01 · 世界入口',
    title: '万象裂陆 · 一张地图管全科',
    subtitle: '以高等数学「阿克西姆城邦」为核心主线，其余 8 大学科各自拥有专属实证小游戏与迷雾探索。',
    locationHint: '底部「裂陆」页 · 顶部可切换剧情、教师与游戏工坊',
    accent: '#0a8a9c',
    icon: Compass,
    highlights: [
      { label: '点选城邦', detail: '点击任意学科徽章切换焦点，双指可缩放全景地图' },
      { label: '高数快体验', detail: '底部浮卡直达「拍照解题」「复习错题」与「高数快体验」' },
      { label: '随时改选学科', detail: '未选学科暂呈迷雾，点击即可驱散或在「档案」调整' },
    ],
  },
  {
    badge: 'STEP 02 · 全题型拍题',
    title: '裂隙扫描 · 拍下任意数学题',
    subtitle: '点击底栏中央菱形扫描键，支持全部数学分支直出分步精讲，也可将微积分题转入 3D 棋局实战。',
    locationHint: '底部中央青色菱形「裂隙扫描」按钮',
    accent: '#0fb5c8',
    icon: Camera,
    highlights: [
      { label: '全题型精讲', detail: '证明、微分方程、线代、概率与微积分均可拍，支持逐步推演' },
      { label: '棋局实战拆题', detail: '7 类一元微积分由 SymPy 独立验算，识别后可手动「精修」' },
      { label: '本地隐私涂黑', detail: '上传前先框选单题并涂黑姓名学号，原图不落盘留存' },
    ],
    quickAction: { id: 'upload', label: '立刻打开拍题台 →' },
  },
  {
    badge: 'STEP 03 · 零幻觉验算',
    title: '3D 棋局 · 错因定位与独立掌握',
    subtitle: '把枯燥刷题变成直观反馈：符号引擎判对错，AI 推测漏项原因，不再「看懂答案却仍做错」。',
    locationHint: '进入任意高数关卡或拍题实战后自动开启',
    accent: '#b07b1c',
    icon: Swords,
    highlights: [
      { label: 'SymPy 符号验算', detail: '支持手写自然公式等价校验，自动识别漏乘内层导数、符号相反' },
      { label: '分级提示不扣血', detail: '卡壳时逐级解锁思路，绝不直接剧透最终结果' },
      { label: '诚实区分掌握度', detail: '独立首答正确与「看过提示后订正」分开统计，防止虚假掌握' },
    ],
  },
  {
    badge: 'STEP 04 · 科学复练',
    title: '公理典籍 · 隐藏答案与遗忘曲线',
    subtitle: '系统把你漏掉的题集中收进典籍，默认遮住答案等你再算一遍，并按复练表现生成单题遗忘曲线。',
    locationHint: '底部「典籍」页 · 错题复练 / 典籍讲义 / 备考计划',
    accent: '#0891b2',
    icon: BookOpen,
    highlights: [
      { label: '遮住答案复练', detail: '点击错题先独立默算提交，再核对解析，真正检验记住没有' },
      { label: '三步变式训练', detail: '围绕薄弱考点生成基础 → 应用 → 迁移三步新题，24h 后提醒复测' },
      { label: '课件大白话精讲', detail: '支持本机解析 PPTX / PDF / DOCX 课件，提炼要点与易错坑' },
    ],
    quickAction: { id: 'library', label: '去看看「公理典籍」→' },
  },
  {
    badge: 'STEP 05 · 共创与课堂',
    title: '游戏工坊 · 茶馆与师生联动',
    subtitle: '想练的知识点没有现成关卡？一句话自己造一局！老师还可一键发卷、查看全班逐题首错率。',
    locationHint: '顶部「工坊」「教师」按钮 & 底部「茶馆」页',
    accent: '#7c3aed',
    icon: Gamepad2,
    highlights: [
      { label: '万象游戏工坊', detail: '输入如「Python print sep/end」，AI 直接把知识规则编译为可玩游戏' },
      { label: '教师工作台', detail: '支持免密示范舱演练、8 位班级码自动发卷与逐题错误率讲评建议' },
      { label: '随时重看引导', detail: '之后可随时在「档案 → 新手引导」重新打开本指南' },
    ],
    quickAction: { id: 'forge', label: '体验「万象游戏工坊」→' },
  },
]

interface Props {
  onClose: () => void
  onQuickJump?: (target: 'upload' | 'library' | 'forge' | 'teacher') => void
}

export function OnboardingTourModal({ onClose, onQuickJump }: Props) {
  const [stepIdx, setStepIdx] = useState(0)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0]
  const Icon = step.icon
  const isLast = stepIdx === TOUR_STEPS.length - 1

  useLayoutEffect(() => {
    const root = cardRef.current
    if (!root || prefersReducedMotion()) return
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-tour-item]'))
    const badge = root.querySelector<HTMLElement>('[data-tour-icon]')
    const handles: Array<{ pause?: () => void }> = []
    if (badge) {
      handles.push(
        animate(badge, {
          scale: [0.82, 1],
          rotate: [-10, 0],
          opacity: [0, 1],
          ease: spring({ bounce: 0.34, duration: 420 }),
          onComplete: () => {
            badge.style.transform = ''
            badge.style.opacity = ''
          },
        }),
      )
    }
    if (items.length > 0) {
      handles.push(
        animate(items, {
          opacity: [0, 1],
          translateY: [14, 0],
          delay: stagger(55, { start: 30 }),
          ease: spring({ bounce: 0.22, duration: 400 }),
          onComplete: () => {
            items.forEach((el) => {
              el.style.transform = ''
              el.style.opacity = ''
            })
          },
        }),
      )
    }
    return () => {
      handles.forEach((h) => h.pause?.())
      if (badge) {
        badge.style.transform = ''
        badge.style.opacity = ''
      }
      items.forEach((el) => {
        el.style.transform = ''
        el.style.opacity = ''
      })
    }
  }, [stepIdx])

  const finishAndClose = (requestClose: () => void, jump?: 'upload' | 'library' | 'forge' | 'teacher') => {
    markOnboardingTourSeen()
    requestClose()
    if (jump && onQuickJump) {
      window.setTimeout(() => onQuickJump(jump), 120)
    }
  }

  return (
    <AnimatedModal
      onClose={() => {
        markOnboardingTourSeen()
        onClose()
      }}
      zIndexClass="z-[95]"
      sheetOnMobile
      staggerMs={34}
      panelClassName="ui-surface w-full max-w-md max-h-[calc(var(--vh,1vh)*88)] rounded-t-[26px] sm:rounded-[24px] border border-[var(--border-strong)] shadow-2xl overflow-hidden flex flex-col"
    >
      {(requestClose) => (
        <>
          {/* Top Progress Strip + Header */}
          <div className="shrink-0 px-4 pt-4 pb-3 border-b border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Sparkles className="w-3 h-3" />
                <span>知汐 · 新手引导（{stepIdx + 1}/{TOUR_STEPS.length}）</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => finishAndClose(requestClose)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium ui-text-muted hover:ui-text-primary cursor-pointer transition"
                >
                  跳过引导
                </button>
                <button
                  type="button"
                  onClick={() => finishAndClose(requestClose)}
                  aria-label="关闭新手引导"
                  className="w-7 h-7 rounded-full ui-elevated ui-text-secondary hover:ui-text-primary flex items-center justify-center cursor-pointer transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Segmented Step Progress Pills */}
            <div className="grid grid-cols-5 gap-1.5">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.badge}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  aria-label={`跳转到第 ${idx + 1} 步：${s.title}`}
                  className="h-1.5 rounded-full transition-all duration-300 cursor-pointer"
                  style={{
                    background:
                      idx <= stepIdx
                        ? step.accent
                        : 'var(--border-subtle)',
                    opacity: idx === stepIdx ? 1 : idx < stepIdx ? 0.55 : 0.6,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Animated Step Body */}
          <div ref={cardRef} data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3.5">
            <div className="flex items-start gap-3">
              <div
                data-tour-icon
                className="w-12 h-12 rounded-[15px] shrink-0 flex items-center justify-center text-white shadow-md"
                style={{ background: `linear-gradient(135deg, ${step.accent}, ${step.accent}cc)` }}
              >
                <Icon className="w-6 h-6" strokeWidth={2} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[10.5px] font-bold tracking-wider uppercase" style={{ color: step.accent }}>
                  {step.badge}
                </div>
                <h2 className="font-display font-bold text-base sm:text-[17px] ui-text-primary leading-snug">
                  {step.title}
                </h2>
              </div>
            </div>

            <p data-tour-item className="text-xs sm:text-[13px] ui-text-secondary leading-relaxed">
              {step.subtitle}
            </p>

            {/* Location Beacon Pill */}
            <div
              data-tour-item
              className="rounded-[11px] px-3 py-2 text-[11.5px] font-medium flex items-center gap-2 border"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" style={{ color: step.accent }} />
              <span>入口位置：{step.locationHint}</span>
            </div>

            {/* 3 Concise Feature Cards */}
            <div className="space-y-2">
              {step.highlights.map((h) => (
                <div
                  key={h.label}
                  data-tour-item
                  className="rounded-[13px] p-3 ui-elevated border border-[var(--border-subtle)] flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: step.accent }} />
                  <div className="min-w-0 text-xs leading-relaxed">
                    <span className="font-bold ui-text-primary">{h.label}：</span>
                    <span className="ui-text-secondary">{h.detail}</span>
                  </div>
                </div>
              ))}
            </div>

            {step.quickAction && onQuickJump && (
              <button
                data-tour-item
                type="button"
                onClick={() => finishAndClose(requestClose, step.quickAction?.id)}
                className="w-full py-2 px-3 rounded-[11px] border border-dashed text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                style={{
                  borderColor: step.accent,
                  color: step.accent,
                  background: 'var(--accent-soft)',
                }}
              >
                <span>{step.quickAction.label}</span>
              </button>
            )}
          </div>

          {/* Footer Navigation */}
          <div className="shrink-0 px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 safe-bottom">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="h-10 px-3.5 rounded-[11px] ui-surface-interactive text-xs font-semibold ui-text-primary flex items-center gap-1 cursor-pointer disabled:opacity-35 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              上一步
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={() => finishAndClose(requestClose)}
                className="flex-1 h-10 px-4 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                完成引导，开启探索 →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="flex-1 h-10 px-4 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                下一步（{stepIdx + 2}/{TOUR_STEPS.length}）
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </>
      )}
    </AnimatedModal>
  )
}
