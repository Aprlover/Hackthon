import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type { ProblemType, TextbookCard } from '../types'
import { loadArchivedNotes } from './v5LearningStore'

export interface CourseQaCitation {
  kind: 'textbook' | 'note'
  topic?: ProblemType
  label: string
}

export interface CourseQaResult {
  matched: boolean
  title: string
  answerText: string
  formulaLatex?: string
  pitfallTip?: string
  citations: CourseQaCitation[]
  suggestedTopic?: ProblemType
  complianceNotice: string
}

export const QUICK_COURSE_QUESTIONS: string[] = [
  '为什么 sin(x)-x 不能直接等价替换？',
  '驻点为什么不一定是极值点？',
  '链式法则为什么老忘乘内层导数？',
  '分部积分怎么选 u 和 dv？',
  '不定积分作答 +C 必须写吗？',
  '二阶导等于 0 一定是拐点吗？',
]

interface IntentRule {
  topic: ProblemType
  keywords: string[]
  title: string
  answerText: string
  formulaLatex: string
  pitfallTip: string
}

const INTENT_RULES: IntentRule[] = [
  {
    topic: 'limit',
    keywords: ['等价', '无穷小', 'sinx-x', 'sin(x)-x', '加减', '洛必达', '泰勒', '0/0', '未定式', '极限', '趋近', '无穷'],
    title: '等价无穷小替换边界与 0/0 型极限策略',
    answerText:
      '等价无穷小（如 sin x ~ x、1 - cos x ~ x²/2）只能在「乘除因子」中直接替换；若出现在「加减法」里且低阶项相消（例如 sin x - x），直接替换会丢失真正起主导作用的高阶项，此时必须改用泰勒展开或洛必达法则。',
    formulaLatex: '\\lim_{x \\to 0} \\frac{\\sin x - x}{x^3} = \\lim_{x \\to 0} \\frac{-x^3/6 + o(x^3)}{x^3} = -\\frac{1}{6}',
    pitfallTip: '先直接代入判别是不是 0/0 或 ∞/∞ 未定式；非未定式千万不要误用洛必达法则。',
  },
  {
    topic: 'extrema',
    keywords: ['驻点', '极值', '伪驻点', 'x^3', 'x³', '三次方', '单调', '极大', '极小', '变号', '不变号'],
    title: '为什么驻点 f\'(x₀)=0 不一定是极值点？',
    answerText:
      'f\'(x₀)=0 只说明切线水平（可能是山顶、山谷，也可能只是上升途中的水平台阶，例如 f(x)=x³ 在 x=0 处）。必须用二阶导符号（f\'\'(x₀)<0 极大、>0 极小）或检验 x₀ 左右两侧一阶导是否真正正负变号。',
    formulaLatex: "f(x)=x^3 \\Rightarrow f'(0)=0,\\; \\text{但 } f'(x)=3x^2 \\ge 0 \\text{ 恒不变号} \\Rightarrow \\text{无极值}",
    pitfallTip: '当 f\'\'(x₀)=0 时二阶导判别法失效，务必退回检验左右两侧一阶导符号变化。',
  },
  {
    topic: 'derivative',
    keywords: ['链式', '内层', '复合', '忘乘', '求导', '切线', '乘积', 'uv', 'sin(x^2)', '导数'],
    title: '复合函数求导「外导内不变，再乘内层导」',
    answerText:
      '遇到复合结构 f(g(x)) 时，想象成两级齿轮传动：先对外层函数求导并保持内层表达式原封不动，再向内逐层乘以内层导数 g\'(x)；遇到乘积 u·v 必须按 (uv)\' = u\'v + uv\' 展开两项求和。',
    formulaLatex: "\\big(f(g(x))\\big)' = f'(g(x)) \\cdot g'(x),\\quad \\big(\\sin(x^2)\\big)' = 2x\\cos(x^2)",
    pitfallTip: '常见失误：把 (sin(x²))\' 错写成 cos(x²) 或 cos(2x)，一定要把外导与内导分开写再相乘。',
  },
  {
    topic: 'inflection',
    keywords: ['拐点', '凹凸', '上凸', '下凸', '二阶导', 'x^4', 'x⁴', '偶次', '曲率', '弯曲'],
    title: '二阶导为 0 不一定是拐点：必须穿零变号',
    answerText:
      '拐点是曲线由上凸（f\'\'<0）切换为下凸（f\'\'>0）的转折点。仅仅满足 f\'\'(x₀)=0 只是候选点；若出现偶次重根（如 f(x)=x⁴ 在 0 处 f\'\'(x)=12x²≥0 恒不变号），弯曲方向没有切换，因此不是拐点。',
    formulaLatex: "f''(x_0)=0 \\;\\land\\; f''(x)\\text{ 在 } x_0 \\text{ 左右异号} \\;\\Longrightarrow\\; (x_0, f(x_0))\\text{ 为拐点}",
    pitfallTip: '答卷别漏写“左右两侧 f\'\'(x) 变号”验证步骤，这是大题最常扣分点。',
  },
  {
    topic: 'definite_integral',
    keywords: ['分部积分', '选u', '选 u', 'dv', '反对幂指三', '定积分', '上下限', '负面积', '牛顿', '莱布尼茨', '对称', '奇函数'],
    title: '定积分与分部积分「反对幂指三」选 u 秘诀',
    answerText:
      '分部积分 ∫u dv = uv - ∫v du 中，按「反三角、对数、幂函数、指数、三角」顺序靠前的优先设 u（求导后会明显简化），靠后的凑进 dv；代入上下限 F(b)-F(a) 时注意 x 轴下方区域贡献负面积。',
    formulaLatex: '\\int u\\,dv = uv - \\int v\\,du,\\quad \\int_a^b f(x)\\,dx = F(b) - F(a)',
    pitfallTip: '先扫一眼积分区间是否关于原点对称：奇函数在 [-a, a] 上定积分直接为 0，省一半计算量。',
  },
  {
    topic: 'indefinite_integral',
    keywords: ['不定积分', '+c', '+ c', '常数c', '原函数', '凑微分', '换元', '三角代换', '反查'],
    title: '不定积分凑微分技巧与「+C」作答说明',
    answerText:
      '原函数族 F(x)+C 代表上下平移、同 x 处切线平行的整族曲线。解题优先找“谁的导数藏在外面”凑出 du = g\'(x)dx；算完后顺手对答案求一次导，能还原回被积函数即 100% 正确。在本平台作答时，+C 写或不写系统都会对你的答案求导精准判分。',
    formulaLatex: "\\int f(x)\\,dx = F(x) + C \\;\\Longleftrightarrow\\; F'(x) = f(x)",
    pitfallTip: '凑微分最常见错因是漏除内层常数系数（如 ∫cos(3x)dx 别忘了乘 1/3）。',
  },
  {
    topic: 'higher_derivative',
    keywords: ['高阶', '二阶导', '三阶导', 'n阶', '莱布尼茨', '循环', '多次求导', '少求'],
    title: '高阶导数递推规律与莱布尼茨公式',
    answerText:
      '求高阶导数每求完一阶应立刻合并同类项，防止后续阶次算术膨胀；三角函数 sin/cos 呈 4 阶周期循环，复合函数如 sin(2x) 每多求一阶都要再乘一次内层系数 2；乘积高阶导优先用莱布尼茨公式，把低次多项式放进迅速截断的项里。',
    formulaLatex: "(uv)^{(n)} = \\sum_{k=0}^n \\binom{n}{k} u^{(k)} v^{(n-k)},\\quad (\\sin 2x)'' = -4\\sin 2x",
    pitfallTip: '高频扣分点：看清题干是二阶 y\'\' 还是三阶 y\'\'\'，不要少求一阶！',
  },
]

const COMPLIANCE_NOTICE = '基于本课程 7 章原创微教材与已归档个人笔记检索生成，仅供参考，重要结论请以教材或教师核验为准。'

function normalizeQuery(q: string): string {
  return q
    .toLowerCase()
    .replace(/[\s，。？！、,.?!:：()（）]/g, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
}

function scoreTextOverlap(normQuery: string, rawQuery: string, corpus: string): number {
  const normCorpus = normalizeQuery(corpus)
  let score = 0
  if (normQuery.length >= 2 && normCorpus.includes(normQuery)) {
    score += 10
  }
  // Extract 2-char Chinese/alphanumeric bigrams for flexible colloquial matching
  const tokens = rawQuery
    .toLowerCase()
    .split(/[\s，。？！、,.?!:：]+/)
    .filter((t) => t.length >= 2)
  tokens.forEach((tok) => {
    if (normCorpus.includes(tok)) score += 3
  })
  for (let i = 0; i < normQuery.length - 1; i++) {
    const bi = normQuery.slice(i, i + 2)
    if (normCorpus.includes(bi)) score += 1
  }
  return score
}

/**
 * Deterministic, zero-hallucination, source-cited course Q&A engine over all 7 original
 * calculus chapters + user's archived blackboard notes. Works 0ms offline & online!
 */
export function queryCourseKnowledge(question: string): CourseQaResult {
  const raw = question.trim()
  const norm = normalizeQuery(raw)
  if (!norm) {
    return {
      matched: false,
      title: '请输入微积分概念、公式或易错疑问',
      answerText: '你可以直接点下方高频问题，或输入如“为什么驻点不一定是极值点”“分部积分怎么选 u”。',
      citations: [],
      complianceNotice: COMPLIANCE_NOTICE,
    }
  }

  // 1. Check user's archived personal notes first for exact personal-note hits
  const archivedNotes = loadArchivedNotes()
  let bestNoteHit: { title: string; heading: string; summary: string; formulaLatex: string; commonTrap: string; score: number } | null =
    null
  for (const note of archivedNotes) {
    for (const kp of note.keyPoints) {
      const s = scoreTextOverlap(norm, raw, `${note.title} ${kp.heading} ${kp.summary} ${kp.commonTrap}`)
      if (s >= 6 && (!bestNoteHit || s > bestNoteHit.score)) {
        bestNoteHit = {
          title: note.title,
          heading: kp.heading,
          summary: kp.summary,
          formulaLatex: kp.formulaLatex,
          commonTrap: kp.commonTrap,
          score: s,
        }
      }
    }
  }

  // 2. Score curated intent rules + 7 original textbook chapters
  let bestIntent: { rule: IntentRule; card: TextbookCard; score: number } | null = null
  for (const rule of INTENT_RULES) {
    const card = ORIGINAL_TEXTBOOK_CARDS.find((c) => c.topic === rule.topic) || ORIGINAL_TEXTBOOK_CARDS[0]
    let score = 0
    for (const kw of rule.keywords) {
      const nkw = normalizeQuery(kw)
      if (nkw && norm.includes(nkw)) {
        score += nkw.length >= 3 ? 6 : 4
      }
    }
    score += scoreTextOverlap(
      norm,
      raw,
      `${card.title} ${card.theoremName} ${card.intuition} ${card.redTrapTitle} ${card.workedExample.questionText}`,
    ) * 0.4

    if (!bestIntent || score > bestIntent.score) {
      bestIntent = { rule, card, score }
    }
  }

  // Combine note hit if strong enough
  if (bestNoteHit && (!bestIntent || bestNoteHit.score > bestIntent.score + 4)) {
    const citations: CourseQaCitation[] = [{ kind: 'note', label: `我的笔记 · ${bestNoteHit.title}` }]
    if (bestIntent && bestIntent.score >= 4) {
      citations.push({
        kind: 'textbook',
        topic: bestIntent.card.topic,
        label: `第 ${bestIntent.card.chapterNo} 章 · ${bestIntent.card.title}`,
      })
    }
    return {
      matched: true,
      title: `${bestNoteHit.heading}（来自已归档笔记）`,
      answerText: bestNoteHit.summary,
      formulaLatex: bestNoteHit.formulaLatex || undefined,
      pitfallTip: bestNoteHit.commonTrap || undefined,
      citations,
      suggestedTopic: bestIntent && bestIntent.score >= 4 ? bestIntent.card.topic : undefined,
      complianceNotice: COMPLIANCE_NOTICE,
    }
  }

  if (bestIntent && bestIntent.score >= 3.2) {
    const citations: CourseQaCitation[] = [
      {
        kind: 'textbook',
        topic: bestIntent.card.topic,
        label: `第 ${bestIntent.card.chapterNo} 章 · ${bestIntent.card.title}`,
      },
    ]
    if (bestNoteHit) {
      citations.push({ kind: 'note', label: `关联个人笔记 · ${bestNoteHit.title}` })
    }
    return {
      matched: true,
      title: bestIntent.rule.title,
      answerText: bestIntent.rule.answerText,
      formulaLatex: bestIntent.rule.formulaLatex,
      pitfallTip: bestIntent.rule.pitfallTip,
      citations,
      suggestedTopic: bestIntent.card.topic,
      complianceNotice: COMPLIANCE_NOTICE,
    }
  }

  // Honest out-of-scope fallback — ZERO hallucination!
  return {
    matched: false,
    title: '暂未在 7 章原创微教材中命中精确结论',
    answerText:
      '当前课程知识库覆盖一元微积分 7 大核心模块（一阶/高阶求导、极值、拐点、定积分、不定积分、极限）与你归档的个人笔记。若这是具体习题，建议直接拍照拆题由 SymPy 独立验算，或在错题卡点击「问老师」发起教师核验。',
    citations: [],
    complianceNotice: COMPLIANCE_NOTICE,
  }
}
