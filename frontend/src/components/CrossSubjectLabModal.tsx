import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FlaskConical,
  Minus,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useAppTheme } from '../utils/theme'
import { saveCrossSubjectLab } from '../utils/v5LearningStore'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  worldId: 'elementia' | 'cybermatrix'
  onClose: () => void
  onCompleted?: () => void
}

interface PyCaseResult {
  inputLabel: string
  expected: string
  actual: string
  passed: boolean
}

const CHEM_SAMPLES = [
  {
    id: 'A',
    batch: '批次 #EL-09（东区 1 号槽）',
    look: '外观：无色透明液体',
    oldSystem: '旧系统状态：绿灯（自动放行）',
    localTest: '本地实测：pH = 11.4 · 滴加酚酞试液立刻呈深红',
    verdict: '强碱性渗漏液！肉眼透明绝不等于安全，旧系统盲目亮绿灯极度危险。',
    isSafe: false,
  },
  {
    id: 'B',
    batch: '批次 #EL-12（引用昨日邻区单据）',
    look: '外观：无色透明液体',
    oldSystem: '旧系统状态：绿灯（沿用昨日镜像检验单）',
    localTest: '本地实测：无今日现场滴定记录，检验单批次号与本槽不匹配',
    verdict: '跨界错配回执！检验单是真的，但它不是眼前这瓶水的检验——必须标为「待核实」。',
    isSafe: false,
  },
  {
    id: 'C',
    batch: '批次 #EL-14（今日现场双复检）',
    look: '外观：无色透明液体',
    oldSystem: '旧系统状态：待核实（人工挂起）',
    localTest: '本地实测：今日现场滴定 pH = 7.05 · 酚酞无色 · 批次号与封签一致',
    verdict: '核验通过！唯有经过今日本地实测且批次号吻合的储水，才允许点亮真实绿灯。',
    isSafe: true,
  },
]

const PY_TASK1_OPTIONS = [
  {
    id: 'or_zero',
    code: 'val = reading or 0\nreturn f"OK_{val}"',
    desc: '沿用旧写法：用 or 0 兜底',
    evalFn: (r: number | null) => `OK_${r || 0}`,
  },
  {
    id: 'if_not',
    code: 'if not reading:\n    return "PENDING"\nreturn f"OK_{reading}"',
    desc: '用 if not reading 拦截空值',
    evalFn: (r: number | null) => (!r ? 'PENDING' : `OK_${r}`),
  },
  {
    id: 'is_none',
    code: 'if reading is None:\n    return "PENDING"\nreturn "SAFE_ZERO" if reading == 0 else f"OK_{reading}"',
    desc: '显式区分 is None 与真实数值 0',
    evalFn: (r: number | null) => (r === null ? 'PENDING' : r === 0 ? 'SAFE_ZERO' : `OK_${r}`),
  },
  {
    id: 'str_cast',
    code: 'return f"OK_{str(reading)}"',
    desc: '直接转字符串放行',
    evalFn: (r: number | null) => `OK_${String(r)}`,
  },
]

const PY_TASK2_OPTIONS = [
  {
    id: 'no_dec',
    code: 'while retries > 0:\n    if ping(): return "CONNECTED"\nreturn "CONNECTED"',
    desc: '不递减 retries，最后兜底返回成功',
    evalFn: (okAt: number | null, maxTry: number) =>
      okAt !== null && okAt <= maxTry ? 'CONNECTED' : 'INFINITE_LOOP (超时熔断!)',
  },
  {
    id: 'dec_fake_ok',
    code: 'while retries > 0:\n    if ping(): return "CONNECTED"\n    retries -= 1\nreturn "CONNECTED"',
    desc: '递减 retries，但耗尽后伪造已连通',
    evalFn: (okAt: number | null, maxTry: number) =>
      okAt !== null && okAt <= maxTry ? 'CONNECTED' : 'CONNECTED',
  },
  {
    id: 'dec_honest',
    code: 'while retries > 0:\n    if ping(): return "CONNECTED"\n    retries -= 1\nreturn "TIMEOUT_UNVERIFIED"',
    desc: '递减 retries，耗尽后诚实返回未核实超时',
    evalFn: (okAt: number | null, maxTry: number) =>
      okAt !== null && okAt <= maxTry ? 'CONNECTED' : 'TIMEOUT_UNVERIFIED',
  },
]

export function CrossSubjectLabModal({ worldId, onClose, onCompleted }: Props) {
  const isChem = worldId === 'elementia'

  // ===== Chemistry State =====
  // Task 1: a Al + b HCl -> c AlCl3 + d H2 (exact minimal integer solution: 2, 6, 2, 3)
  const [coef, setCoef] = useState({ a: 1, b: 2, c: 1, d: 1 })
  const [chemStep1Done, setChemStep1Done] = useState(false)
  const [chemStep1Msg, setChemStep1Msg] = useState<string | null>(null)
  const [selectedSample, setSelectedSample] = useState<string | null>(null)
  const [chemStep2Done, setChemStep2Done] = useState(false)

  // ===== Python State =====
  const [pyChoice1, setPyChoice1] = useState<string>('is_none')
  const [pyResults1, setPyResults1] = useState<PyCaseResult[] | null>(null)
  const [pyStep1Done, setPyStep1Done] = useState(false)

  const [pyChoice2, setPyChoice2] = useState<string>('dec_honest')
  const [pyResults2, setPyResults2] = useState<PyCaseResult[] | null>(null)
  const [pyStep2Done, setPyStep2Done] = useState(false)

  const [savedDone, setSavedDone] = useState(false)

  // Chemistry atom balance counts (100% deterministic)
  const alLeft = coef.a
  const alRight = coef.c
  const hLeft = coef.b
  const hRight = 2 * coef.d
  const clLeft = coef.b
  const clRight = 3 * coef.c
  const alBalanced = alLeft === alRight
  const hBalanced = hLeft === hRight
  const clBalanced = clLeft === clRight
  const allAtomsBalanced = alBalanced && hBalanced && clBalanced

  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y))
  const coefGcd = gcd(gcd(coef.a, coef.b), gcd(coef.c, coef.d))

  const handleCheckChemBalance = () => {
    if (!allAtomsBalanced) {
      setChemStep1Msg(
        `尚未守恒：Al(${alLeft} vs ${alRight})、H(${hLeft} vs ${hRight})、Cl(${clLeft} vs ${clRight})，请继续微调系数。`,
      )
      return
    }
    if (coefGcd > 1) {
      setChemStep1Msg(`原子已守恒，但系数组 (${coef.a},${coef.b},${coef.c},${coef.d}) 还可同除以 ${coefGcd} 化为最简整数比！`)
      return
    }
    setChemStep1Done(true)
    setChemStep1Msg('✓ 原子守恒校验通过：2Al + 6HCl = 2AlCl₃ + 3H₂↑（最简整数比，左右 Al=2、H=6、Cl=6）。')
    if (chemStep2Done) persistCompletion('elementia')
  }

  const handlePickSample = (sampleId: string) => {
    setSelectedSample(sampleId)
    const found = CHEM_SAMPLES.find((s) => s.id === sampleId)
    if (found?.isSafe) {
      setChemStep2Done(true)
      if (chemStep1Done) persistCompletion('elementia')
    }
  }

  const handleRunPy1 = () => {
    const opt = PY_TASK1_OPTIONS.find((o) => o.id === pyChoice1) || PY_TASK1_OPTIONS[0]
    const cases: Array<{ label: string; input: number | null; expected: string }> = [
      { label: 'reading = 0（真零值）', input: 0, expected: 'SAFE_ZERO' },
      { label: 'reading = None（断联空缺）', input: null, expected: 'PENDING' },
      { label: 'reading = 4.2（正常实测）', input: 4.2, expected: 'OK_4.2' },
    ]
    const results = cases.map((c) => {
      const actual = opt.evalFn(c.input)
      return { inputLabel: c.label, expected: c.expected, actual, passed: actual === c.expected }
    })
    setPyResults1(results)
    const allPass = results.every((r) => r.passed)
    setPyStep1Done(allPass)
    if (allPass && pyStep2Done) persistCompletion('cybermatrix')
  }

  const handleRunPy2 = () => {
    const opt = PY_TASK2_OPTIONS.find((o) => o.id === pyChoice2) || PY_TASK2_OPTIONS[0]
    const cases: Array<{ label: string; okAt: number | null; maxTry: number; expected: string }> = [
      { label: '第 1 次连通（max=3）', okAt: 1, maxTry: 3, expected: 'CONNECTED' },
      { label: '第 3 次连通（max=3）', okAt: 3, maxTry: 3, expected: 'CONNECTED' },
      { label: '全程断网（max=3）', okAt: null, maxTry: 3, expected: 'TIMEOUT_UNVERIFIED' },
    ]
    const results = cases.map((c) => {
      const actual = opt.evalFn(c.okAt, c.maxTry)
      return { inputLabel: c.label, expected: c.expected, actual, passed: actual === c.expected }
    })
    setPyResults2(results)
    const allPass = results.every((r) => r.passed)
    setPyStep2Done(allPass)
    if (allPass && pyStep1Done) persistCompletion('cybermatrix')
  }

  const persistCompletion = (target: 'elementia' | 'cybermatrix') => {
    saveCrossSubjectLab(
      target === 'elementia'
        ? {
            worldId: 'elementia',
            subject: '化学',
            title: '《两瓶同色的水》原子守恒与批次滴定校准',
            passedCount: 2,
            totalCount: 2,
            summary: '配平 2Al+6HCl=2AlCl₃+3H₂↑ 并识别出唯一本地复检批次 #EL-14',
          }
        : {
            worldId: 'cybermatrix',
            subject: 'Python',
            title: '《没有响的那一声》空值判别与循环边界修复',
            passedCount: 2,
            totalCount: 2,
            summary: '区分 is None 与真零值 0，修复 while 死循环并诚实返回超时未核实',
          },
    )
    setSavedDone(true)
    onCompleted?.()
  }

  const { theme } = useAppTheme()
  const isDark = theme === 'dark'
  const allPassed = isChem ? chemStep1Done && chemStep2Done : pyStep1Done && pyStep2Done
  const accent = isChem ? '#9333ea' : '#0891b2'
  const accentText = isChem
    ? isDark
      ? '#c084fc'
      : '#7e22ce'
    : isDark
      ? '#22d3ee'
      : '#0e7490'

  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[92]"
      staggerMs={35}
      panelClassName="w-full md:max-w-2xl max-h-[calc(var(--vh,1vh)*92)] ui-surface rounded-t-[24px] md:rounded-[24px] border border-[var(--codex-line)] flex flex-col overflow-hidden shadow-2xl safe-bottom"
    >
      {(requestClose) => (
        <>
        {/* Header */}
        <div
          data-anime-stagger
          className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2"
          style={{
            background: isChem
              ? 'linear-gradient(135deg, rgba(147,51,234,0.14), rgba(15,23,42,0.04))'
              : 'linear-gradient(135deg, rgba(8,145,178,0.14), rgba(15,23,42,0.04))',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 text-white"
              style={{ background: accent }}
            >
              {isChem ? <FlaskConical className="w-4.5 h-4.5" /> : <Code2 className="w-4.5 h-4.5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-sm md:text-base font-bold font-display ui-text-primary truncate">
                  {isChem ? '元素公国 · 化学实证微实验' : '矩阵特区 · Python 逻辑排错微实验'}
                </h2>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                  style={{ background: `${accent}24`, color: accentText }}
                >
                  跨学科统一协议原型
                </span>
              </div>
              <p className="text-[11px] ui-text-muted truncate">
                {isChem
                  ? '《两瓶同色的水》· 确定性原子守恒配平 + 本地批次滴定识破假绿灯'
                  : '《没有响的那一声》· 拦截 None 伪零值 + 修复循环边界（实时用例断言）'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="关闭跨学科微实验"
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Lore Banner */}
          <div className="rounded-[12px] ui-elevated p-3 border border-[var(--border-subtle)] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentText }} />
            <div className="space-y-0.5 leading-relaxed ui-text-secondary">
              <div className="font-bold ui-text-primary">
                {isChem
                  ? '平行支流 AX-04（汐）的现场回执：「这份检验是真的。可它不是这瓶水的检验。」'
                  : '平行支流 AX-03（汐）的现场回执：「它不是收到了零，而是根本没有收到。」'}
              </div>
              <div>
                完成下方 2 道确定性实证校准后，将立即点亮本邦国修复进度并归档至「档案 → 个人学情诊断报告」。
              </div>
            </div>
          </div>

          {isChem ? (
            <>
              {/* CHEM TASK 1: Atom Conservation Equation Balancing */}
              <div className="rounded-[16px] border border-[var(--border-subtle)] p-3.5 space-y-3 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold ui-text-primary text-[13px]">
                    实证 1 / 2 · 氧化还原净化反应原子守恒配平
                  </span>
                  {chemStep1Done && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                      <CheckCircle2 className="w-3 h-3" /> 已守恒
                    </span>
                  )}
                </div>

                <div className="rounded-[12px] ui-elevated p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-sm font-bold ui-text-primary">
                    {(
                      [
                        { k: 'a' as const, formula: 'Al' },
                        { k: 'b' as const, formula: 'HCl' },
                        { k: 'c' as const, formula: 'AlCl₃' },
                        { k: 'd' as const, formula: 'H₂↑' },
                      ] as const
                    ).map((item, idx) => (
                      <div key={item.k} className="inline-flex items-center gap-1.5">
                        {idx === 1 && <span className="ui-text-muted">+</span>}
                        {idx === 2 && <span className="px-1 text-purple-400">→</span>}
                        {idx === 3 && <span className="ui-text-muted">+</span>}
                        <div className="inline-flex items-center rounded-[9px] border border-[var(--border-strong)] overflow-hidden bg-[var(--bg-surface)]">
                          <button
                            type="button"
                            onClick={() =>
                              setCoef((prev) => ({ ...prev, [item.k]: Math.max(1, prev[item.k] - 1) }))
                            }
                            className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                            aria-label={`减少 ${item.formula} 系数`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center tabular-nums font-bold" style={{ color: accentText }}>
                            {coef[item.k]}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCoef((prev) => ({ ...prev, [item.k]: Math.min(9, prev[item.k] + 1) }))
                            }
                            className="w-6 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                            aria-label={`增加 ${item.formula} 系数`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span>{item.formula}</span>
                      </div>
                    ))}
                  </div>

                  {/* Live Deterministic Atom Conservation Meter */}
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px] tabular-nums">
                    {[
                      { el: 'Al 铝原子', l: alLeft, r: alRight, ok: alBalanced },
                      { el: 'H 氢原子', l: hLeft, r: hRight, ok: hBalanced },
                      { el: 'Cl 氯原子', l: clLeft, r: clRight, ok: clBalanced },
                    ].map((row) => (
                      <div
                        key={row.el}
                        className="rounded-[9px] py-1.5 px-2 border"
                        style={{
                          borderColor: row.ok ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)',
                          background: row.ok ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.08)',
                        }}
                      >
                        <div className="font-semibold ui-text-primary">{row.el}</div>
                        <div style={{ color: row.ok ? 'var(--semantic-ok)' : 'var(--semantic-warn)' }}>
                          左 {row.l} {row.ok ? '=' : '≠'} 右 {row.r}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {chemStep1Msg && (
                  <div
                    className="px-3 py-2 rounded-[10px] text-[11.5px] leading-relaxed"
                    style={{
                      background: chemStep1Done ? 'var(--semantic-ok-soft)' : 'var(--semantic-warn-soft)',
                      color: chemStep1Done ? 'var(--semantic-ok)' : 'var(--semantic-warn)',
                    }}
                  >
                    {chemStep1Msg}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCoef({ a: 1, b: 2, c: 1, d: 1 })
                      setChemStep1Done(false)
                      setChemStep1Msg(null)
                    }}
                    className="h-8 px-3 rounded-[9px] ui-elevated ui-text-secondary text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> 重置系数
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckChemBalance}
                    className="h-8 px-4 rounded-[9px] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    style={{ background: accent }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> 核验原子守恒
                  </button>
                </div>
              </div>

              {/* CHEM TASK 2: Batch Titration False-Green Audit */}
              <div className="rounded-[16px] border border-[var(--border-subtle)] p-3.5 space-y-3 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold ui-text-primary text-[13px]">
                    实证 2 / 2 · 《两瓶同色的水》批次滴定识破假绿灯
                  </span>
                  {chemStep2Done && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                      <CheckCircle2 className="w-3 h-3" /> 已放行真批次
                    </span>
                  )}
                </div>
                <p className="ui-text-secondary leading-relaxed">
                  三槽储水肉眼均为无色透明，旧调度系统已擅自给 A、B 两槽亮起绿灯。请根据<strong>本地实测 pH、酚酞指示剂反应与批次号</strong>，选出唯一可以安全放行的批次：
                </p>

                <div className="space-y-2">
                  {CHEM_SAMPLES.map((s) => {
                    const picked = selectedSample === s.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handlePickSample(s.id)}
                        className="w-full text-left rounded-[12px] p-3 border transition cursor-pointer space-y-1"
                        style={{
                          borderColor: picked
                            ? s.isSafe
                              ? 'var(--semantic-ok)'
                              : 'var(--semantic-err)'
                            : 'var(--border-subtle)',
                          background: picked
                            ? s.isSafe
                              ? 'var(--semantic-ok-soft)'
                              : 'var(--semantic-err-soft)'
                            : 'var(--bg-elevated)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold ui-text-primary">{s.batch}</span>
                          <span className="text-[10px] ui-text-muted">{s.look}</span>
                        </div>
                        <div className="text-[11px] ui-text-secondary">{s.oldSystem}</div>
                        <div className="text-[11px] font-medium ui-text-primary">{s.localTest}</div>
                        {picked && (
                          <div
                            className="pt-1 text-[11px] font-semibold flex items-start gap-1"
                            style={{ color: s.isSafe ? 'var(--semantic-ok)' : 'var(--semantic-err)' }}
                          >
                            {s.isSafe ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            )}
                            <span>{s.verdict}</span>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* PYTHON TASK 1: None vs 0 */}
              <div className="rounded-[16px] border border-[var(--border-subtle)] p-3.5 space-y-3 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold ui-text-primary text-[13px]">
                    实证 1 / 2 · 拦截伪零值（区分 None 与真实数值 0）
                  </span>
                  {pyStep1Done && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                      <CheckCircle2 className="w-3 h-3" /> 3/3 用例通过
                    </span>
                  )}
                </div>
                <p className="ui-text-secondary leading-relaxed">
                  矩阵特区传感器断联时会返回 <code className="px-1 rounded ui-elevated font-mono">None</code>，但实测沉降为 0 时也会返回 <code className="px-1 rounded ui-elevated font-mono">0</code>。请选择正确修复补丁并运行 3 组断言测试：
                </p>

                <div className="space-y-1.5">
                  {PY_TASK1_OPTIONS.map((opt) => {
                    const active = pyChoice1 === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPyChoice1(opt.id)}
                        className="w-full text-left rounded-[11px] p-2.5 border transition cursor-pointer space-y-1"
                        style={{
                          borderColor: active ? accent : 'var(--border-subtle)',
                          background: active ? `${accent}14` : 'var(--bg-elevated)',
                        }}
                      >
                        <div className="text-[11px] font-semibold ui-text-primary">{opt.desc}</div>
                        <pre className="text-[10.5px] font-mono ui-text-secondary whitespace-pre-wrap leading-snug">
                          {opt.code}
                        </pre>
                      </button>
                    )
                  })}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunPy1}
                    className="h-8 px-4 rounded-[9px] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    style={{ background: accent }}
                  >
                    <Play className="w-3.5 h-3.5" /> 运行 3 组测试用例
                  </button>
                </div>

                {pyResults1 && (
                  <div className="space-y-1 rounded-[10px] ui-elevated p-2.5">
                    {pyResults1.map((r) => (
                      <div key={r.inputLabel} className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="ui-text-primary truncate">{r.inputLabel}</span>
                        <span style={{ color: r.passed ? 'var(--semantic-ok)' : 'var(--semantic-err)' }}>
                          {r.passed ? `PASS (${r.actual})` : `FAIL: 得 ${r.actual} ≠ ${r.expected}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PYTHON TASK 2: While Loop Boundary Guard */}
              <div className="rounded-[16px] border border-[var(--border-subtle)] p-3.5 space-y-3 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold ui-text-primary text-[13px]">
                    实证 2 / 2 · 修复死循环与诚实超时返回
                  </span>
                  {pyStep2Done && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500">
                      <CheckCircle2 className="w-3 h-3" /> 3/3 用例通过
                    </span>
                  )}
                </div>
                <p className="ui-text-secondary leading-relaxed">
                  闸机握手函数需最多重试 <code className="px-1 rounded ui-elevated font-mono">retries</code> 次；若全部失败，严禁伪造成功状态，必须诚实返回 <code className="px-1 rounded ui-elevated font-mono">"TIMEOUT_UNVERIFIED"</code>：
                </p>

                <div className="space-y-1.5">
                  {PY_TASK2_OPTIONS.map((opt) => {
                    const active = pyChoice2 === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPyChoice2(opt.id)}
                        className="w-full text-left rounded-[11px] p-2.5 border transition cursor-pointer space-y-1"
                        style={{
                          borderColor: active ? accent : 'var(--border-subtle)',
                          background: active ? `${accent}14` : 'var(--bg-elevated)',
                        }}
                      >
                        <div className="text-[11px] font-semibold ui-text-primary">{opt.desc}</div>
                        <pre className="text-[10.5px] font-mono ui-text-secondary whitespace-pre-wrap leading-snug">
                          {opt.code}
                        </pre>
                      </button>
                    )
                  })}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunPy2}
                    className="h-8 px-4 rounded-[9px] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    style={{ background: accent }}
                  >
                    <Play className="w-3.5 h-3.5" /> 运行 3 组边界测试
                  </button>
                </div>

                {pyResults2 && (
                  <div className="space-y-1 rounded-[10px] ui-elevated p-2.5">
                    {pyResults2.map((r) => (
                      <div key={r.inputLabel} className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="ui-text-primary truncate">{r.inputLabel}</span>
                        <span style={{ color: r.passed ? 'var(--semantic-ok)' : 'var(--semantic-err)' }}>
                          {r.passed ? `PASS (${r.actual})` : `FAIL: 得 ${r.actual} ≠ ${r.expected}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Completion Reward Banner */}
          {allPassed && (
            <div
              className="rounded-[14px] p-3.5 border flex items-center justify-between gap-3"
              style={{
                background: 'var(--semantic-ok-soft)',
                borderColor: 'rgba(16,185,129,0.4)',
              }}
            >
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-1.5 text-[13px]" style={{ color: 'var(--semantic-ok)' }}>
                  <Sparkles className="w-4 h-4" />
                  {isChem ? '元素公国 · 化学实证原型已通关！' : '矩阵特区 · Python 实证原型已通关！'}
                </div>
                <div className="text-[11px] ui-text-secondary">
                  {savedDone
                    ? '已点亮本邦国实证进度并自动归档至「档案 → 个人学情诊断报告」。'
                    : '确定性校验全部通过。'}
                </div>
              </div>
              <button
                type="button"
                onClick={requestClose}
                className="h-8 px-3.5 rounded-[9px] font-semibold text-xs shrink-0 cursor-pointer"
                style={{ background: 'var(--semantic-ok)', color: 'var(--accent-fg)' }}
              >
                返回大陆
              </button>
            </div>
          )}

          <div className="text-[10.5px] ui-text-muted text-center">
            说明：本模块采用纯确定性规则/断言引擎在本地实时校验（零大模型幻觉），用于验证《万象裂陆》多学科统一实证教学协议。
          </div>
        </div>
        </>
      )}
    </AnimatedModal>
  )
}
