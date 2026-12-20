import type { BattleProblemItem, BattleState, ExtractedProblemInput, ProblemType } from '../types'

export const lessons = {
  chain: ['链式法则', '先圈出内层函数，再把外层导数乘以内层导数。'],
  product: ['乘积求导', '分别写出两项，每次只对一个因子求导，最后相加。'],
  derivative: ['一阶求导', '逐项核对幂次、系数和正负号。'],
  higher_derivative: ['高阶导数', '每求一次导数就另起一行，核对阶数再提交。'],
  extrema: ['极值判断', '驻点只是候选。比较一阶导数在两侧的符号。'],
  inflection: ['拐点判断', '列出二阶导数为零的点，再检查两侧是否变号。'],
  definite_integral: ['定积分', '画出正负区间，按上限值减下限值计算有向面积。'],
  indefinite_integral: ['不定积分', '对自己的原函数求导反查，完整书写时记得积分常数。'],
  limit: ['极限计算', '分清单侧和双侧，先比较左右趋近的结果。'],
} as const
export type Skill = keyof typeof lessons
const KEY = 'axiom_mastery_v1'
export const DAY = 86400000
type Evidence = {
  id: string
  skill: Skill
  firstWrong: boolean
  solved: boolean
  clean: boolean
  transfer: boolean
  time: number
  signature: number
}

export function readEvidence(): Evidence[] {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(items) ? items.filter(x => x && Object.prototype.hasOwnProperty.call(lessons, x.skill) && Number.isFinite(x.time)) : []
  } catch { return [] }
}

export function skillOf(p: Pick<BattleProblemItem, 'exprSympy' | 'problemType'>, rule = ''): Skill {
  if (p.problemType !== 'derivative') return p.problemType
  const expression = p.exprSympy.replace(/\s/g, '')
  if (/乘法法则|乘积求导/.test(rule) || /[a-z0-9)]\*(sin|cos|exp|log)\(/.test(expression)) return 'product'
  if (/链式/.test(rule) || /(?:sin|cos|exp|log|tan)\((?![a-z]\))[^)]*[a-z]/.test(expression) || /\([^)]*[a-z].*\)\*\*/.test(expression)) return 'chain'
  return 'derivative'
}

function signature(p: BattleProblemItem) {
  const text = [p.exprSympy, p.lowerBound, p.upperBound].join('|')
  return Array.from(text).reduce((value, c) => (Math.imul(value, 31) + c.charCodeAt(0)) | 0, 0)
}

export function recordEvidence(p: BattleProblemItem, correct: boolean, helped: boolean, rule = '',
  focus?: Skill, now = Date.now()) {
  const rows = readEvidence()
  const prior = rows.find(r => r.id === p.problemId)
  if (prior?.solved) return
  const firstWrong = prior?.firstWrong || !correct || p.wrongAttempts > 0
  const clean = correct && !firstWrong && !helped && !p.viewedAnswer && !p.hintsUnlocked && !p.timeoutCount
  const item: Evidence = {
    id: p.problemId, skill: focus ?? prior?.skill ?? skillOf(p, rule),
    firstWrong, clean, solved: correct, time: now, signature: signature(p),
    transfer: !!focus && p.originalNumber === 3,
  }
  const next = [item, ...rows.filter(r => r.id !== item.id)].slice(0, 200)
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { return false }
  return true
}

export function progress(skill: Skill, rows = readEvidence(), now = Date.now()) {
  const recent = rows.filter(r => r.skill === skill).slice(0, 20)
  const independent = recent.filter(r => r.clean)
  const misses = recent.filter(r => r.firstWrong).length
  const latest = recent[0]
  const gap = recent.findIndex(r => !r.clean)
  const streak = gap < 0 ? recent : recent.slice(0, gap)
  const transfer = streak.find((r, i) => r.transfer && streak.slice(i + 1).some(x => x.signature !== r.signature))
  const retained = transfer && streak.some(r => r.time - transfer.time >= DAY && r.signature !== transfer.signature)
  const due = !!transfer && !retained && now - transfer.time >= DAY
  const stage = !latest ? '待练习' : !latest.solved ? '待订正' : !latest.clean ? '初步理解'
    : retained ? '间隔复测通过' : transfer ? '迁移通过' : '独立答对'
  return { skill, misses, clean: independent.length, count: recent.length, stage, due, latest, transfer }
}

export function recommend(rows = readEvidence(), now = Date.now()) {
  const skills = Array.from(new Set(rows.map(r => r.skill)))
  const rank = (k: Skill) => {
    const p = progress(k, rows, now)
    return (p.due ? 100 : !p.latest?.solved ? 70 : !p.latest.clean ? 40 : p.transfer ? 0 : 20) + p.misses
  }
  return skills.sort((a,b) => rank(b) - rank(a))[0] ?? 'chain'
}

export function buildVariants(skill: Skill, n: number, advanced: boolean): ExtractedProblemInput[] {
  const k = String(n), next = String(n + 1)
  const kind: ProblemType = skill === 'chain' || skill === 'product' ? 'derivative' : skill
  const seeds: Record<Skill, string[]> = {
    chain: ['sin('+k+'*x)', 'exp(x**2+'+k+')', 'log('+k+'*x**2+1)'],
    product: ['x*sin('+k+'*x)', 'x**2*exp('+k+'*x)', '(x+'+k+')*cos(x)'],
    derivative: [k+'*x**2', 'x**3-'+k+'*x', 'x**4+'+k+'*x**2-3*x'],
    higher_derivative: [k+'*x**3', 'x**4-'+k+'*x**2', 'sin('+k+'*x)'],
    extrema: ['(x-'+k+')**2', '-(x+'+k+')**4', '(x-'+next+')**3'],
    inflection: ['(x-'+k+')**3', '(x+'+k+')**4', '(x-'+next+')**5'],
    definite_integral: [k+'*x', 'x**2-'+k, k+'*x-1'],
    indefinite_integral: [k+'*x', 'x**2+'+k+'*x', 'cos('+k+'*x)'],
    limit: ['sin('+k+'*x)/x', '(exp('+k+'*x)-1)/x', k+'/x'],
  }
  const extension: Record<Skill, string[]> = {
    chain: ['cos('+k+'*x+1)', 'sin('+k+'*x**2)', 'exp(sin('+k+'*x))'],
    product: ['x**2*cos('+k+'*x)', '(x+'+k+')*exp(x)', 'exp(x)*sin('+k+'*x)'],
    derivative: [k+'*x**3-2*x', 'x**4-'+k+'*x**2', 'x**5-'+k+'*x**3+cos(x)'],
    higher_derivative: [k+'*x**4-x**3', k+'*x**5+x**3', 'exp('+k+'*x)'],
    extrema: ['(x+'+k+')**4', '(x-'+k+')**3', '-(x-'+next+')**6'],
    inflection: ['(x+'+k+')**5', '(x-'+k+')**6', '(x+'+next+')**7'],
    definite_integral: [k+'*x-1', k+'*x**2-1', 'sin(x)+'+k+'*x'],
    indefinite_integral: [k+'*x**3-2*x', 'exp('+k+'*x)', 'sin('+k+'*x)'],
    limit: ['sin('+k+'*x)/('+next+'*x)', '(1-cos('+k+'*x))/x**2', k+'/x**2'],
  }
  return (advanced ? extension : seeds)[skill].map((exprSympy, i) => ({
    tempId: 'train-' + i, problemType: kind, exprSympy, variable: 'x',
    stem: ['基础', '应用', '迁移'][i] + ' · ' + lessons[skill][0] + ' · ' + exprSympy.replace(/\*\*/g, '^'),
    lowerBound: kind === 'limit' ? '0' : kind === 'definite_integral' ? (i === 2 ? '-1' : '0') : undefined,
    upperBound: kind === 'definite_integral' ? '1' : undefined,
    llmDifficultyEstimate: i + (advanced ? 2 : 1), openingTaunt: '', unsupportedReason: '', aiUnverifiedSolution: '',
  }))
}

export function trainingPlan(focus: Skill, rows = readEvidence()) {
  const p = progress(focus, rows)
  const number = 2 + rows.filter(r => r.skill === focus).length % 11
  const basic = buildVariants(focus, number, false)
  const harder = buildVariants(focus, number, true)
  return {
    title: lessons[focus][0] + ' · 三步变式', mode: 'practice' as const,
    sourceType: 'goal_adventure' as const, sortByDifficulty: false, goalText: lessons[focus][1],
    problems: basic,
    adaptive: { focus, misses: p.misses, clean: p.clean, alternatives: harder },
  }
}

export function reportFor(battle: BattleState) {
  const ids = new Set(battle.problems.map(p => p.problemId))
  const rows = readEvidence().filter(row => ids.has(row.id))
  return { rows, focus: recommend(rows) }
}
