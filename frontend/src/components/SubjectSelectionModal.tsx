import { QuickTrial } from './MasteryPanel'
import { Check, Compass, Plus, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { AXIOMVERSE_DOMAINS } from '../data/axiomverseDomains'
import {
  ALL_DISCIPLINE_WORLD_IDS,
  DEFAULT_SELECTED_WORLD_IDS,
  type SubjectSelectionPrefs,
} from '../utils/v5LearningStore'
import { grades } from '../utils/gradePractice'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  mode: 'onboarding' | 'edit'
  onTrial?: (battle: import('../types').BattleState) => void
  initialPrefs: SubjectSelectionPrefs
  onConfirm: (nextPrefs: SubjectSelectionPrefs) => void
  onClose?: () => void
}

const OTHER_SUBJECT_SUGGESTIONS = ['线性代数', '概率统计', '经济学', '法学', '心理学', '艺术设计']

export function SubjectSelectionModal({ mode, initialPrefs, onConfirm, onClose, onTrial }: Props) {
  const [grade, setGrade] = useState<number | undefined>(mode === 'edit' ? initialPrefs.grade ?? 13 : undefined)
  const [choosingGrade, setChoosingGrade] = useState(mode === 'onboarding')
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialPrefs.selectedWorldIds.length > 0 ? [...initialPrefs.selectedWorldIds] : [...DEFAULT_SELECTED_WORLD_IDS],
  )
  const [customEnabled, setCustomEnabled] = useState<boolean>(initialPrefs.customSubjectEnabled)
  const [customName, setCustomName] = useState<string>(initialPrefs.customSubjectName || '')
  const [hintMsg, setHintMsg] = useState<string | null>(null)

  const toggleWorld = (worldId: string) => {
    setHintMsg(null)
    setSelectedIds((prev) =>
      prev.includes(worldId) ? prev.filter((id) => id !== worldId) : [...prev, worldId],
    )
  }

  const handleSelectAll = () => {
    setHintMsg(null)
    setSelectedIds([...ALL_DISCIPLINE_WORLD_IDS])
  }

  const handleSelectRecommended = () => {
    setHintMsg(null)
    setSelectedIds([...DEFAULT_SELECTED_WORLD_IDS])
  }

  const handleSubmit = () => {
    const trimmedCustom = customName.trim()
    if (selectedIds.length === 0 && !(customEnabled && trimmedCustom)) {
      setHintMsg('请至少勾选 1 门修习学科，或启用「其他学科」填入自定义名称。')
      return
    }
    if (customEnabled && !trimmedCustom) {
      setHintMsg('已勾选「其他学科」，请输入想拓荒的学科名称（或再次点击取消勾选）。')
      return
    }
    onConfirm({
      grade,
      hasCompletedOnboarding: true,
      selectedWorldIds: selectedIds.length > 0 ? selectedIds : ['axiom'],
      customSubjectEnabled: customEnabled && Boolean(trimmedCustom),
      customSubjectName: trimmedCustom,
    })
  }

  return (
    <AnimatedModal
      onClose={mode === 'edit' ? onClose : undefined}
      closeOnBackdrop={mode === 'edit'}
      closeOnEscape={mode === 'edit'}
      zIndexClass="z-[96]"
      staggerMs={26}
      panelClassName="force-dark w-full md:max-w-lg max-h-[calc(var(--vh,1vh)*92)] rounded-t-[24px] md:rounded-[24px] border border-[#e6c36a]/35 bg-[#091120] text-slate-100 flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.75)] safe-bottom"
    >
      {(requestClose) => choosingGrade ? (
        <div className="overflow-y-auto p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-amber-200 tracking-[.18em]">万象裂陆 · 学习起点</span>
            {mode === 'edit' && <button onClick={requestClose} aria-label="关闭"><X /></button>}
          </div>
          <div>
            <h2 className="font-display text-xl font-bold">你想学哪个年级的内容？</h2>
            {onTrial && <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-300">
              <span>评审入口 · 联网试做一题，不更改年级</span>
              <QuickTrial onStart={onTrial} />
            </div>}
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">选择适合你的水平。数学地图和工坊 AI 会据此出题，之后可在档案中调整。</p>
          </div>
          {['小学','初中','高中','大学及以上'].map((section,i) => (
            <fieldset key={section}>
              {i < 3 && <legend className="text-xs text-slate-400 mb-2">{section}</legend>}
              <div className={i === 3 ? 'grid' : 'grid grid-cols-3 gap-2'}>
                {grades.slice([0,6,9,12][i], [6,9,12,13][i]).map(label => {
                  const id = grades.indexOf(label) + 1
                  return <button type="button" key={label} aria-pressed={grade === id} onClick={() => setGrade(id)}
                    className="rounded-xl border border-white/15 bg-white/5 py-3 text-sm aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300/15 aria-pressed:text-cyan-200">{label}</button>
                })}
              </div>
            </fieldset>
          ))}
          <button type="button" disabled={!grade} onClick={() => setChoosingGrade(false)}
            className="order-cta rounded-xl py-3 w-full font-semibold disabled:opacity-40">下一步 · 选择学科 →</button>
        </div>
      ) : (
        <>
        {/* Header */}
        <div
          className="shrink-0 px-4 pt-4 pb-3 border-b border-white/10"
          style={{
            background:
              'linear-gradient(135deg, rgba(15, 181, 200, 0.16) 0%, rgba(230, 195, 106, 0.14) 55%, rgba(9, 17, 32, 0.2) 100%)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.22em] uppercase text-[#e6c36a]">
                <Compass className="w-3.5 h-3.5" />
                <span>{mode === 'onboarding' ? 'FIRST ARRIVAL · 万象修习契约' : 'MY DISCIPLINES · 修习版图管理'}</span>
              </div>
              <h2 className="text-[17px] font-black font-display text-white mt-0.5">
                {mode === 'onboarding' ? '选择你想开启的修习学科' : '调整你的修习学科与迷雾范围'}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                选中的邦国将在裂陆中清朗显形；未选学科会暂被迷雾笼罩，随时可在地图点击或「档案」重新开启。
              </p>
            </div>
            {mode === 'edit' && onClose && (
              <button
                type="button"
                onClick={requestClose}
                className="w-8 h-8 rounded-[10px] bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                aria-label="关闭学科设置"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button type="button" className="mt-2 text-xs text-cyan-200 py-1" onClick={() => setChoosingGrade(true)}>
            {grades[(grade ?? 13) - 1]} · 更换年级
          </button>
          {/* Fast Presets Bar (Judge-Friendly Zero Friction) */}
          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[11px] text-slate-300 tabular-nums">
              已选 <strong className="text-[#3fe0ee]">{selectedIds.length}</strong> / 9 门学科
              {customEnabled && customName.trim() && (
                <span className="ml-1.5 text-[#e6c36a] font-semibold">+ {customName.trim()}</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectRecommended}
                className="h-7 px-2.5 rounded-full bg-white/8 hover:bg-white/14 border border-white/15 text-[10.5px] font-semibold text-slate-200 cursor-pointer transition"
              >
                推荐组合
              </button>
              <button
                type="button"
                onClick={handleSelectAll}
                className="h-7 px-2.5 rounded-full bg-[#e6c36a]/18 hover:bg-[#e6c36a]/28 border border-[#e6c36a]/55 text-[10.5px] font-bold text-[#fef3c7] cursor-pointer transition flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3 text-[#e6c36a]" />
                全选 9 域（评委体验）
              </button>
            </div>
          </div>
        </div>

        {/* Body: 9 Disciplines + 10th "Other" Frontier Option */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {AXIOMVERSE_DOMAINS.map((d) => {
              const active = selectedIds.includes(d.worldId)
              const isMath = d.worldId === 'axiom'
              return (
                <button
                  key={d.worldId}
                  data-anime-stagger
                  type="button"
                  onClick={() => toggleWorld(d.worldId)}
                  className="relative rounded-[14px] p-2.5 text-left border transition-all cursor-pointer active:scale-[0.97]"
                  style={{
                    background: active
                      ? `linear-gradient(155deg, ${d.accent}2e 0%, rgba(12, 22, 38, 0.96) 100%)`
                      : 'rgba(15, 23, 42, 0.62)',
                    borderColor: active ? d.accent : 'rgba(148, 163, 184, 0.2)',
                    boxShadow: active ? `0 0 18px ${d.accent}28` : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="w-7 h-7 rounded-[9px] flex items-center justify-center text-[11px] font-black font-display shrink-0"
                      style={{
                        background: active ? d.accent : 'rgba(255,255,255,0.08)',
                        color: active ? '#ffffff' : '#94a3b8',
                      }}
                    >
                      {d.heroMonogram}
                    </span>
                    <span
                      className="w-4.5 h-4.5 rounded-full flex items-center justify-center border transition"
                      style={{
                        background: active ? d.accent : 'transparent',
                        borderColor: active ? d.accent : 'rgba(148, 163, 184, 0.4)',
                        color: '#ffffff',
                      }}
                    >
                      {active && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                  </div>

                  <div className="mt-2">
                    <div className="flex items-center gap-1">
                      <span className={`text-[13px] font-bold font-display ${active ? 'text-white' : 'text-slate-300'}`}>
                        {d.subject}
                      </span>
                      {isMath && (
                        <span className="px-1 py-[1px] rounded bg-cyan-400/20 text-[#7be9f5] text-[8.5px] font-bold">
                          主线
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{d.name}</div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* 10th Option: "Other Discipline" (Links straight into Uncharted Frontier!) */}
          <div
            className="rounded-[15px] border transition-all overflow-hidden"
            style={{
              background: customEnabled
                ? 'linear-gradient(135deg, rgba(230, 195, 106, 0.16) 0%, rgba(12, 22, 38, 0.95) 100%)'
                : 'rgba(15, 23, 42, 0.56)',
              borderColor: customEnabled ? 'rgba(230, 195, 106, 0.72)' : 'rgba(148, 163, 184, 0.24)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setHintMsg(null)
                setCustomEnabled((v) => !v)
              }}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                  style={{
                    background: customEnabled ? '#c9a24a' : 'rgba(255,255,255,0.08)',
                    color: customEnabled ? '#091120' : '#e6c36a',
                  }}
                >
                  <Plus className="w-4 h-4" strokeWidth={2.6} />
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold font-display text-white flex items-center gap-1.5">
                    <span>其他学科</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#e6c36a]/20 text-[#fef3c7]">
                      未测秘境自定义拓荒
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                    勾选并填写你想要的学科，将自动在裂陆外缘点亮专属未知拓荒锚点
                  </div>
                </div>
              </div>
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition"
                style={{
                  background: customEnabled ? '#e6c36a' : 'transparent',
                  borderColor: customEnabled ? '#e6c36a' : 'rgba(148, 163, 184, 0.45)',
                  color: '#091120',
                }}
              >
                {customEnabled && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
              </span>
            </button>

            {customEnabled && (
              <div className="px-3.5 pb-3.5 pt-0.5 space-y-2 border-t border-white/10">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => {
                    setHintMsg(null)
                    setCustomName(e.target.value)
                  }}
                  maxLength={14}
                  placeholder="输入你想修习的新学科（如：线性代数、经济学、法学）"
                  className="w-full h-10 px-3 rounded-[10px] bg-[#060d19] border border-[#e6c36a]/45 text-slate-100 placeholder:text-slate-500 text-[15px] md:text-xs focus:outline-none focus:border-[#e6c36a]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {OTHER_SUBJECT_SUGGESTIONS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setHintMsg(null)
                        setCustomName(chip)
                      }}
                      className="px-2 py-1 rounded-full text-[10.5px] border border-white/15 bg-white/5 hover:bg-[#e6c36a]/20 hover:border-[#e6c36a]/55 text-slate-200 cursor-pointer transition"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {hintMsg && (
            <div className="px-3 py-2 rounded-[10px] bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200">
              {hintMsg}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 px-4 py-3 border-t border-white/10 bg-[#070d19] flex items-center gap-2">
          {mode === 'onboarding' && (
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  grade,
                  hasCompletedOnboarding: true,
                  selectedWorldIds: [...ALL_DISCIPLINE_WORLD_IDS],
                  customSubjectEnabled: false,
                  customSubjectName: '',
                })
              }
              className="h-11 px-3.5 rounded-[12px] bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-300 cursor-pointer shrink-0 transition"
            >
              跳过并全开
            </button>
          )}
          <button
            type="button"
            onClick={handleSubmit}
            className="flex-1 h-11 px-4 rounded-[12px] order-cta font-display text-[13px] font-bold tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {mode === 'onboarding' ? '点亮所选邦国 · 踏入万象裂陆' : '保存学科配置并更新裂陆迷雾'}
            </span>
          </button>
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
