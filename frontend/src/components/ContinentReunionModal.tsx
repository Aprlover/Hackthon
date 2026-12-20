import { Check, Compass, Mail, Sparkles, X } from 'lucide-react'
import { animate, stagger } from 'animejs'
import { prefersReducedMotion } from '../utils/animeMotion'
import { useEffect, useState } from 'react'
import {
  CONTINENT_ENDING_CHOICES,
  PARALLEL_XI_DISPATCHES,
  type ContinentEndingChoice,
} from '../data/storyScripts'
import { AnimatedModal } from './AnimatedModal'

function revealReunionStage(root: HTMLDivElement | null) {
  if (!root || prefersReducedMotion()) return
  const effects = [
    animate(root.children, { y: [14, 0], opacity: [0, 1], duration: 420, delay: stagger(95), ease: 'outCubic' }),
  ]
  const cards = root.querySelectorAll('[data-reflection]')
  if (cards.length) effects.push(animate(cards, {
    scale: [.88, 1], y: [9, 0], opacity: [0, 1], duration: 460,
    delay: stagger(75, { start: 160 }), ease: 'outBack',
  }))
  const seam = root.querySelector('[data-seam]')
  if (seam) effects.push(animate(seam, {
    scaleY: [0, 1, 1], opacity: [0, 1, .18], duration: 1450, ease: 'inOutSine',
  }))
  return () => effects.forEach(effect => effect.revert())
}

interface Props {
  alreadyUnified: boolean
  chosenEndingId?: ContinentEndingChoice['id']
  onCompleteReunion: (endingId: ContinentEndingChoice['id']) => void
  onClose: () => void
}

type ReunionStage = 'ignite' | 'mirror' | 'cenzhou' | 'pact'

/**
 * 「九陆重聚 · 群汐共鸣」终章互动演出：
 * 1) 远方八块碎陆依次点亮真实暖灯
 * 2) 裂隙闭合前 1.5 秒镜面映出平行裂隙中手持不同器物的其他「汐」隔空颔首（合陆后仍只有一个汐）
 * 3) 守桥人岑舟递出第二只杯子，展示渡界台八封不同学科编号、却同署「汐」字的真回信
 * 4) 玩家敲下「等你。」并选定新大陆协作态度 → 迷雾海退散、解锁外围「未知远境」拓荒版图！
 */
export function ContinentReunionModal({
  alreadyUnified,
  chosenEndingId,
  onCompleteReunion,
  onClose,
}: Props) {
  const [stage, setStage] = useState<ReunionStage>('ignite')
  const [litCount, setLitCount] = useState(0)
  const [selectedEnding, setSelectedEnding] = useState<ContinentEndingChoice['id']>(
    chosenEndingId || 'cooperate',
  )

  useEffect(() => {
    if (stage !== 'ignite') return
    setLitCount(0)
    const timer = window.setInterval(() => {
      setLitCount((prev) => {
        if (prev >= PARALLEL_XI_DISPATCHES.length) {
          window.clearInterval(timer)
          return prev
        }
        return prev + 1
      })
    }, 240)
    return () => window.clearInterval(timer)
  }, [stage])

  const activeEnding =
    CONTINENT_ENDING_CHOICES.find((e) => e.id === selectedEnding) || CONTINENT_ENDING_CHOICES[0]

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[98]"
      sheetOnMobile={false}
      staggerMs={40}
      panelClassName="theme-adaptive-modal obsidian-glass w-full max-w-lg rounded-[24px] overflow-hidden shadow-2xl flex flex-col max-h-[calc(var(--vh,1vh)*90)] border border-[#e6c36a]/38"
    >
      {(requestClose) => (
        <>
        {/* Top Stage Header */}
        <div
          className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2"
          style={{
            background:
              'linear-gradient(135deg, rgba(15,181,200,0.22) 0%, rgba(10,16,28,0.92) 55%, rgba(230,195,106,0.2) 100%)',
          }}
        >
          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.24em] text-[#e6c36a] font-bold uppercase">
              FINALE · SHATTERED CONTINENT REUNION
            </div>
            <h2 className="text-[15px] font-bold font-display text-white truncate">
              {stage === 'ignite'
                ? '第三幕 · 远方八陆相继点亮'
                : stage === 'mirror'
                  ? '镜面闭合前的最后一瞬 · 群汐共鸣'
                  : stage === 'cenzhou'
                    ? '守桥人岑舟的第二只杯子与八封真回信'
                    : '终章协定 · 掀开未知远境'}
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="关闭终章演出"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div key={stage} ref={revealReunionStage} className="p-4 overflow-y-auto no-scrollbar space-y-3.5">
          {/* STAGE 1: Sequential 8-Nation True Light Ignition */}
          {stage === 'ignite' && (
            <>
              <div className="rounded-[14px] p-3 bg-white/5 border border-cyan-300/20 text-xs text-slate-200 leading-relaxed">
                <p>
                  阿克西姆城邦的齿轮重新稳步咬合。汐站在南端黑曜断崖边深吸一口气，正准备独自寻找通往下一块碎陆的路——
                </p>
                <p className="mt-1.5 text-[#3fe0ee] font-semibold">
                  忽然间，裂谷彼岸的八片邦国竟毫无征兆地依次亮起了真实的暖灯！
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {PARALLEL_XI_DISPATCHES.map((d, idx) => {
                  const isLit = idx < litCount
                  return (
                    <div
                      data-reflection key={d.code}
                      className="rounded-[12px] p-2.5 border transition-all duration-300"
                      style={
                        isLit
                          ? {
                              background: 'rgba(230, 195, 106, 0.12)',
                              borderColor: 'rgba(230, 195, 106, 0.55)',
                              transform: 'scale(1)',
                            }
                          : {
                              background: 'rgba(255, 255, 255, 0.03)',
                              borderColor: 'rgba(255, 90, 78, 0.2)',
                              opacity: 0.45,
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px]">
                        <span className="font-bold font-display text-white truncate">
                          {d.subject} · {d.nationName}
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            background: isLit ? '#e6c36a' : '#ff5a4e',
                            boxShadow: isLit ? '0 0 8px #e6c36a' : 'none',
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-[#e6c36a]/90 mt-0.5 truncate">
                        {isLit ? `${d.testimonyTitle} · 实测暖灯已亮` : '黑曜裂隙阻隔中…'}
                      </div>
                    </div>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={() => setStage('mirror')}
                className="w-full h-10 rounded-[12px] order-cta font-display text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>九陆跨过深渊合拢 · 望向最后一道镜面裂隙 →</span>
              </button>
            </>
          )}

          {/* STAGE 2: 1.5s Vertical Mirror-Rift Parallel Xis Reflection */}
          {stage === 'mirror' && (
            <>
              <div
                className="relative rounded-[16px] overflow-hidden border border-[#e6c36a]/45 p-4 space-y-3"
                style={{
                  background:
                    'radial-gradient(circle at 50% 45%, rgba(63,224,238,0.16) 0%, rgba(7,12,24,0.96) 72%)',
                }}
              >
                {/* Vertical Golden Closing Mirror Seam */}
                <div
                  aria-hidden="true"
                  data-seam className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-transparent via-[#fde68a] to-transparent shadow-[0_0_20px_#e6c36a]"
                />

                <div className="relative z-10 flex items-center justify-center gap-3">
                  <img
                    src="/assets/vn/xi_warm.webp"
                    alt="本大陆唯一的汐"
                    className="w-16 h-16 shrink-0 rounded-2xl object-cover object-top bg-[#0c1424] border-2 border-[#3fe0ee] shadow-[0_0_18px_rgba(63,224,238,0.55)]"
                  />
                  <div className="text-left max-w-[230px]">
                    <div className="text-[10px] font-mono text-[#e6c36a]">RULE II · 一陆一汐 · 信息跨界不传人</div>
                    <p className="text-xs text-slate-100 leading-relaxed mt-0.5">
                      在最后一道垂直镜面化作金线闭合前的一瞬，镜中映出另外八道平行裂隙里的「汐」，正手握各自学科的仪器同时向她微笑颔首——
                    </p>
                  </div>
                </div>

                {/* 8 Parallel Xi Reflections Across the Seam */}
                <div className="relative z-10 grid grid-cols-2 min-[440px]:grid-cols-4 gap-1.5 pt-1">
                  {PARALLEL_XI_DISPATCHES.map((d) => (
                    <div
                      data-reflection key={d.code}
                      className="rounded-[10px] px-1.5 py-2 bg-black/65 border border-[#3fe0ee]/30 text-center space-y-0.5"
                    >
                      <div className="text-[9px] font-mono font-bold text-[#3fe0ee]">{d.code}</div>
                      <div className="text-[10.5px] font-bold font-display text-white">{d.subject}·汐</div>
                      <div className="text-[10px] text-slate-300">{d.artifact}</div>
                    </div>
                  ))}
                </div>

                <p className="relative z-10 text-center text-[11px] text-[#f3e2b0] font-semibold">
                  下一秒，镜面化作金缮光脉彻底缝合。完整的大陆上，依然只有她这唯一一个「汐」。
                </p>
              </div>

              <button
                type="button"
                onClick={() => setStage('cenzhou')}
                className="w-full h-10 rounded-[12px] order-cta font-display text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>走上方舟大桥 · 读八封回信 →</span>
              </button>
            </>
          )}

          {/* STAGE 3: Cen Zhou's Second Cup + 8 Dispatches All Signed "汐" */}
          {stage === 'cenzhou' && (
            <>
              <div
                className="rounded-[14px] p-3.5 border space-y-2"
                style={{
                  background: 'rgba(230, 195, 106, 0.1)',
                  borderColor: 'rgba(230, 195, 106, 0.35)',
                }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold font-display text-[#e6c36a]">守桥人 · 岑舟（递出窗台第二只温热茶杯）</span>
                  <span className="text-[10px] text-amber-200/80">方舟桥城</span>
                </div>
                <p className="text-xs text-slate-100 leading-relaxed">
                  「桥合拢了，这只一直留着的杯子终于派上用场了。你从来不是一个人在修这片大陆——在你咬牙补回那第三笔水位读数时，另外八个世界里的你，也正一步步把破碎的土地拼回完整。」
                </p>
              </div>

              <div className="space-y-1.5 max-h-[210px] overflow-y-auto no-scrollbar pr-0.5">
                {PARALLEL_XI_DISPATCHES.map((d) => (
                  <div
                    data-reflection key={d.code}
                    className="rounded-[11px] p-2.5 bg-white/5 border border-white/10 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#3fe0ee]">
                        {d.code} · {d.nationName} {d.testimonyTitle}
                      </span>
                      <span className="font-display font-bold text-[#e6c36a] shrink-0">署名：{d.signature}</span>
                    </div>
                    <p className="text-slate-300 leading-snug">{d.verifiedLine}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-[10px] px-3 py-2 bg-[#0fb5c8]/12 border border-[#3fe0ee]/30 text-[11px] text-cyan-100">
                电台传来真人声音：「还有两个人没到，我们按高地新路线去接。」汐删掉虚假的「人都到了」，敲下：
                <strong className="text-white ml-1">「等你。」</strong>
              </div>

              <button
                type="button"
                onClick={() => setStage('pact')}
                className="w-full h-10 rounded-[12px] order-cta font-display text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>签署新大陆协定 · 驱散外围白雾海 →</span>
              </button>
            </>
          )}

          {/* STAGE 4: 4 Ending Stances + Unlock Vast Uncharted Outer Frontier */}
          {stage === 'pact' && (
            <>
              <div className="text-xs text-slate-300 leading-relaxed">
                九邦拼合归位，外围航海白雾海正在向四周推开。请为重聚后的万象大陆选择未来的协作协定（无善恶隐藏分，各有代价）：
              </div>

              <div className="space-y-2">
                {CONTINENT_ENDING_CHOICES.map((opt) => {
                  const active = selectedEnding === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedEnding(opt.id)}
                      className="w-full text-left rounded-[12px] p-3 border transition cursor-pointer space-y-1"
                      style={
                        active
                          ? {
                              background: 'rgba(63, 224, 238, 0.14)',
                              borderColor: '#3fe0ee',
                            }
                          : {
                              background: 'rgba(255, 255, 255, 0.04)',
                              borderColor: 'rgba(255, 255, 255, 0.1)',
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-display text-white">
                          {opt.code} | {opt.title}
                        </span>
                        {active && <Check className="w-4 h-4 text-[#3fe0ee] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-snug">{opt.subtitle}</p>
                      {active && (
                        <div className="pt-1.5 mt-1 border-t border-white/10 space-y-1 text-[10.5px]">
                          <p className="text-cyan-100">{opt.epilogueLine}</p>
                          <p className="text-[#e6c36a]">{opt.tradeoff}</p>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="rounded-[12px] p-3 bg-[#e6c36a]/10 border border-[#e6c36a]/35 text-[11px] text-amber-100 leading-relaxed">
                <strong className="text-[#e6c36a]">✦ 未知远境解锁：</strong>
                完成合陆后，九邦海岸线外的白雾海将向四周退散，开放<strong>「未知远境 · 拓荒上传新学科地图」</strong>锚点，允许后续扩张更辽阔的大陆版图。
              </div>

              <button
                type="button"
                onClick={() => onCompleteReunion(activeEnding.id)}
                className="w-full h-11 rounded-[12px] order-cta font-display text-[13.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{alreadyUnified ? '保存协定 · 返回完整大陆与未知远境' : '合陆完成 · 掀开外围未知远境地图 →'}</span>
              </button>
            </>
          )}
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
