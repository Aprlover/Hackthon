/**
 * Courseware Plain-Language Summarizer, Micro-Podcast Generator, Feynman Flashcards,
 * and High-Rated Online Explanation Aggregator (Req 6).
 *
 * Plan B Architecture:
 * 1. Tries Backend Teammate B endpoint `POST /api/ai/summarize-courseware`
 * 2. Falls back to optional user-entered BYO OpenAI-compatible LLM (`aiClientConfig.ts`)
 * 3. Falls back seamlessly to zero-config deterministic local plain-language engine
 * Also auto-archives into `saveArchivedNote` so `courseQaEngine.ts` retrieves it immediately!
 */

import { api } from '../api'
import { callByoChatCompletion, isByoAiReady } from './aiClientConfig'
import { truncateCleanly } from './gameForgeStore'
import { saveArchivedNote } from './v5LearningStore'

export interface PlainLanguageCard {
  concept: string
  formalDefinition: string
  plainTranslation: string
  realLifeAnalogy: string
  examMnemonic: string
  pitfalls: string[]
  formulaLatex?: string
}

export interface FeynmanFlashcard {
  id: string
  frontQuestion: string
  backAnswer: string
  feynmanPrompt: string
}

export interface ExternalExplanationLink {
  id: string
  platform: 'B站高收藏' | '知乎高赞大白话' | '中国大学MOOC' | '3Blue1Brown / 精选名师'
  title: string
  subtitle: string
  url: string
  badge: string
  accent: string
}

export interface CuratedInstructorRef {
  instructor: string
  platform: string
  highlight: string
  searchQuery: string
  url: string
}

export interface CoursewareSummaryArtifact {
  id: string
  title: string
  worldId: string
  subject: string
  fileKind: string
  sourceEngine: 'backend_ai' | 'byo_ai' | 'local_engine'
  plainCards: PlainLanguageCard[]
  podcastScript: string
  flashcards: FeynmanFlashcard[]
  extractedKeywords: string[]
  externalLinks: ExternalExplanationLink[]
  curatedInstructors: CuratedInstructorRef[]
  createdAt: string
}

const KEY_SAVED_ARTIFACTS = 'axiom_v6_courseware_artifacts'

export const CURATED_INSTRUCTORS_BY_WORLD: Record<string, CuratedInstructorRef[]> = {
  axiom: [
    {
      instructor: '宋浩老师官方',
      platform: 'B站 · 播放破亿',
      highlight: '《高等数学》零基础通俗精讲，极值/积分例题全覆盖',
      searchQuery: '宋浩 高等数学',
      url: 'https://search.bilibili.com/all?keyword=%E5%AE%8B%E6%B5%A9+%E9%AB%98%E7%AD%89%E6%95%B0%E5%AD%A6&order=stow',
    },
    {
      instructor: '3Blue1Brown',
      platform: 'B站 / YouTube',
      highlight: '《微积分的本质》可视化神作，彻底看懂导数与积分几何直觉',
      searchQuery: '3Blue1Brown 微积分的本质',
      url: 'https://search.bilibili.com/all?keyword=3Blue1Brown+%E5%BE%AE%E7%A7%AF%E5%88%86%E7%9A%84%E6%9C%AC%E8%B4%A8&order=stow',
    },
    {
      instructor: '武忠祥 / 汤家凤高分合集',
      platform: 'B站 · 考研/期末',
      highlight: '中值定理、洛必达避坑与定积分对称性秒杀技巧',
      searchQuery: '武忠祥 高等数学 冲刺',
      url: 'https://search.bilibili.com/all?keyword=%E6%AD%A6%E5%BF%A0%E7%A5%A5+%E9%AB%98%E7%AD%89%E6%95%B0%E5%AD%A6&order=stow',
    },
  ],
  entropy: [
    {
      instructor: '物理竞赛/大物 · 黄夫人 / 妈咪说',
      platform: 'B站高收藏',
      highlight: '斜抛、刚体转动与电磁学通俗直觉建模',
      searchQuery: '大学物理 力学 机械能守恒 精讲',
      url: 'https://search.bilibili.com/all?keyword=%E5%A4%A7%E5%AD%A6%E7%89%A9%E7%90%86+%E5%8A%9B%E5%AD%A6+%E7%B2%BE%E8%AE%B2&order=stow',
    },
    {
      instructor: '费曼物理学讲义导读',
      platform: '知乎 / MOOC',
      highlight: '从第一性原理直觉理解能量守恒与加速度积分',
      searchQuery: '费曼物理学讲义 通俗理解',
      url: 'https://www.zhihu.com/search?type=content&q=%E8%B4%B9%E6%9B%BC%E7%89%A9%E7%90%86%E5%AD%A6%E8%AE%B2%E4%B9%89+%E9%80%9A%E4%BF%97',
    },
  ],
  elementia: [
    {
      instructor: '一化儿',
      platform: 'B站 · 高口碑化学',
      highlight: '酸碱中和滴定误差分析、氧化还原配平超通俗口诀',
      searchQuery: '一化儿 酸碱滴定 误差分析',
      url: 'https://search.bilibili.com/all?keyword=%E4%B8%80%E5%8C%96%E5%84%BF+%E9%85%B8%E7%A2%B1%E6%BB%B4%E5%AE%9A&order=stow',
    },
    {
      instructor: '中国大学MOOC · 无机与分析化学',
      platform: 'MOOC 国家精品',
      highlight: '滴定规范操作、弯月面读数与化学平衡定量计算',
      searchQuery: '分析化学 酸碱滴定',
      url: 'https://www.icourse163.org/search.htm?search=%E5%88%86%E6%9E%90%E5%8C%96%E5%AD%A6',
    },
  ],
  cybermatrix: [
    {
      instructor: '黑马程序员 / 廖雪峰 Python',
      platform: 'B站高收藏',
      highlight: 'None 判空、循环边界与数据结构实战排错',
      searchQuery: 'Python 入门到实战 精讲',
      url: 'https://search.bilibili.com/all?keyword=Python+%E7%AE%97%E6%B3%95+%E6%95%B0%E6%8D%AE%E7%BB%93%E6%9E%84&order=stow',
    },
    {
      instructor: 'Hello 算法可视化图解',
      platform: '知乎高赞',
      highlight: '用动画与生活类比讲透时间复杂度 O(n log n) 与递归栈',
      searchQuery: 'Hello算法 时间复杂度 通俗',
      url: 'https://www.zhihu.com/search?type=content&q=Hello%E7%AE%97%E6%B3%95+%E6%97%B6%E9%97%B4%E5%A4%8D%E6%9D%82%E5%BA%A6',
    },
  ],
  babel: [
    {
      instructor: '英语兔',
      platform: 'B站 · 语法天花板',
      highlight: '一个视频讲透英语核心语法、定语从句与长难句拆分',
      searchQuery: '英语兔 长难句 定语从句',
      url: 'https://search.bilibili.com/all?keyword=%E8%8B%B1%E8%AF%AD%E5%85%94+%E5%AE%9A%E8%AF%AD%E4%BB%8E%E5%8F%A5&order=stow',
    },
    {
      instructor: '田静长难句精讲',
      platform: 'B站高收藏',
      highlight: '四六级/考研高频长难句找主干三步法',
      searchQuery: '田静 长难句 找主干',
      url: 'https://search.bilibili.com/all?keyword=%E7%94%B0%E9%9D%99+%E9%95%BF%E9%9A%BE%E5%8F%A5&order=stow',
    },
  ],
  chronos: [
    {
      instructor: '历史调研室 / 渤海小吏',
      platform: 'B站高收藏',
      highlight: '用因果逻辑与地图推演串起中外历史时间轴',
      searchQuery: '历史调研室 宋代 工业革命',
      url: 'https://search.bilibili.com/all?keyword=%E5%8E%86%E5%8F%B2%E8%B0%83%E7%A0%94%E5%AE%A4&order=stow',
    },
  ],
  eden: [
    {
      instructor: '汉水丑生 / 生物精讲',
      platform: 'B站高收藏',
      highlight: '显微镜倒像口诀、质壁分离与 DNA 复制转录动画精讲',
      searchQuery: '显微镜操作 质壁分离 精讲',
      url: 'https://search.bilibili.com/all?keyword=%E6%98%BE%E5%BE%AE%E9%95%9C+%E8%B4%A8%E5%A3%81%E5%88%86%E7%A6%BB&order=stow',
    },
  ],
  terra: [
    {
      instructor: '地理小课堂 / 星球研究所',
      platform: 'B站高收藏',
      highlight: '等高线地形判读「凸高为谷、凸低为脊」与洋流气候模型',
      searchQuery: '等高线判读 洋流 气候 精讲',
      url: 'https://search.bilibili.com/all?keyword=%E7%AD%89%E9%AB%98%E7%BA%BF+%E6%B4%8B%E6%B5%81+%E7%B2%BE%E8%AE%B2&order=stow',
    },
  ],
  ark: [
    {
      instructor: '结构力学精讲 · 桁架零杆判断',
      platform: 'B站 / 中国大学MOOC',
      highlight: '截面法/结点法秒算桁架拉压杆件内力与挠度校核',
      searchQuery: '结构力学 桁架 结点法 截面法',
      url: 'https://search.bilibili.com/all?keyword=%E7%BB%93%E6%9E%84%E5%8A%9B%E5%AD%A6+%E6%A1%81%E6%9E%B6+%E7%BB%93%E7%82%B9%E6%B3%95&order=stow',
    },
  ],
}

export const DEMO_COURSEWARE_PRESETS: Array<{
  id: string
  worldId: string
  subject: string
  title: string
  rawText: string
}> = [
  {
    id: 'demo-calc-slides',
    worldId: 'axiom',
    subject: '数学',
    title: '第3讲_微积分链式法则与极值判别.pptx',
    rawText: [
      '【第 1 页】复合函数求导与链式法则',
      '设 y = f(u), u = g(x)，若两者均可导，则 dy/dx = f\'(u) · g\'(x)。',
      '典型易错：求 sin(x^2) 导数时忘记乘以内层导数 2x。',
      '【第 2 页】驻点与函数极值的充要条件',
      '使 f\'(x0)=0 的点称为驻点。注意驻点不一定是极值点，例如 f(x)=x^3 在 x=0 处一阶导恒非负不变号。',
      '判别方法：第一充分条件看左右两侧 f\'(x) 正负号切换；第二充分条件看 f\'\'(x0) 符号（<0极大，>0极小）。',
      '【第 3 页】定积分对称性与分部积分口诀',
      '对称区间 [-a, a] 上奇函数积分为 0，偶函数为 2 倍半区间积分。分部积分遵循「反对幂指三」选 u 顺序。',
    ].join('\n'),
  },
  {
    id: 'demo-chem-titration',
    worldId: 'elementia',
    subject: '化学',
    title: '实验04_酸碱中和滴定与误差分析.pdf',
    rawText: [
      '【第 1 页】酸碱中和滴定规范步骤（SOP）',
      '标准流程：检漏 -> 蒸馏水洗涤 -> 用标准 NaOH 溶液润洗碱式滴定管 -> 排尽尖嘴气泡 -> 平视凹液面记录初读数 V1。',
      '绝对禁区：锥形瓶只能用蒸馏水洗净，严禁用待测酸液润洗！否则残留溶质增多导致 c(测) 偏高。',
      '【第 2 页】弯月面视差与误差分析规律',
      '滴定管 0 刻度在上。俯视读数偏小，仰视读数偏大。若初读仰视、终读俯视，则消耗体积 ΔV = V2 - V1 偏小，结果偏低。',
      '【第 3 页】酚酞终点判断与浓度计算',
      '加入最后一滴标准碱液，溶液由无色变为浅粉红色且半分钟（30s）内不褪色，即为终点。公式 c(测) = c(标)*(V2 - V1)/V(酸)。',
    ].join('\n'),
  },
  {
    id: 'demo-py-complexity',
    worldId: 'cybermatrix',
    subject: 'Python',
    title: 'Lecture06_Python空值判别与算法时间复杂度.md',
    rawText: [
      '【第 1 页】None 与 0 的本质区别',
      '在 Python 中 None 表示对象缺失，0 是合法整数值。使用 if not x 会同时命中 None、0 和空字符串，造成真零值误判。规范写法必须使用 if x is None。',
      '【第 2 页】循环终止条件与边界保护',
      'while 循环必须确保控制变量朝终止条件单调收敛（例如 retries -= 1），并在超时后诚实返回未核实状态，严禁静默伪造成功。',
      '【第 3 页】常见时间复杂度排序',
      '效率从高到低：O(1) 哈希查找 < O(log n) 二分查找 < O(n) 线性扫描 < O(n log n) 归并排序 < O(n^2) 双重循环。',
    ].join('\n'),
  },
]

const STOPWORDS = new Set([
  '第1页',
  '第2页',
  '第3页',
  '例如',
  '我们',
  '可以',
  '进行',
  '通过',
  '如果',
  '注意',
  '以及',
  '或者',
  '但是',
  '因此',
  '需要',
  '方法',
  '问题',
  '内容',
  '总结',
  '概念',
  '使用',
])

export function extractCoursewareKeywords(title: string, rawText: string, subject: string): string[] {
  const combined = `${title} ${rawText}`
  const counts = new Map<string, number>()

  // Priority domain terms & Chinese 2-6 char technical phrases / English terms
  const domainMatches =
    combined.match(
      /(?:链式法则|极值判别|驻点|定积分|不定积分|分部积分|等价无穷小|洛必达|泰勒展开|拐点|酸碱滴定|中和滴定|误差分析|酚酞|弯月面|润洗|质壁分离|显微镜|双螺旋|碱基互补|生态稳态|等高线|鞍部|洋流|桁架|结点法|截面法|斜抛运动|机械能守恒|时间复杂度|二分查找|递归栈|定语从句|词根词缀|史料鉴伪|is None|while|O\(n\s*log\s*n\)|O\(n\^2\))/gi,
    ) || []

  domainMatches.forEach((m) => {
    const clean = m.trim()
    counts.set(clean, (counts.get(clean) || 0) + 5)
  })

  // Extract headings inside 【...】 or lines before colon
  const lines = rawText.split(/\r?\n/)
  lines.forEach((line) => {
    const clean = line.replace(/^【第\s*\d+\s*页】/, '').trim()
    if (clean.length >= 3 && clean.length <= 22 && !clean.includes('。')) {
      const token = clean.replace(/[：:（(].*$/, '').trim()
      if (token.length >= 2 && !STOPWORDS.has(token)) {
        counts.set(token, (counts.get(token) || 0) + 3)
      }
    }
  })

  // Fallback Chinese phrases
  const zhTokens = combined.match(/[\u4e00-\u9fa5]{3,6}/g) || []
  zhTokens.forEach((t) => {
    if (!STOPWORDS.has(t) && !/^第.+页/.test(t)) {
      counts.set(t, (counts.get(t) || 0) + 1)
    }
  })

  const ranked = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .filter((k, idx, arr) => arr.findIndex((o) => o.includes(k) && o !== k) === -1 || idx < 2)
    .slice(0, 6)

  if (ranked.length === 0) {
    return [subject, title.replace(/\.\w+$/, '').slice(0, 14) || '核心知识点']
  }
  return ranked
}

export function buildExternalExplanationLinks(
  subject: string,
  keywords: string[],
  title: string,
): ExternalExplanationLink[] {
  const mainKw = keywords.slice(0, 2).join(' ') || title.replace(/\.\w+$/, '')
  const query = `${subject} ${mainKw}`.trim()
  const enc = encodeURIComponent(query)
  const encKw = encodeURIComponent(mainKw)

  return [
    {
      id: 'ext-bili',
      platform: 'B站高收藏',
      title: `B 站最多收藏讲解：「${mainKw}」`,
      subtitle: '自动按「最多收藏」排序，直达高分通俗视频讲解',
      url: `https://search.bilibili.com/all?keyword=${enc}&order=stow`,
      badge: '最多收藏排序',
      accent: '#fb7299',
    },
    {
      id: 'ext-zhihu',
      platform: '知乎高赞大白话',
      title: `知乎通俗直觉回答：「${mainKw} 如何通俗理解」`,
      subtitle: '直达高赞答主的类比拆解与避坑总结',
      url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(`${query} 通俗理解`)}`,
      badge: '高赞大白话',
      accent: '#0066ff',
    },
    {
      id: 'ext-mooc',
      platform: '中国大学MOOC',
      title: `中国大学 MOOC 精品课程：「${mainKw}」`,
      subtitle: '权威高校配套章节微课与随堂测验',
      url: `https://www.icourse163.org/search.htm?search=${encKw}`,
      badge: '国家精品课',
      accent: '#00c758',
    },
    {
      id: 'ext-3b1b',
      platform: '3Blue1Brown / 精选名师',
      title: `可视化直觉神作检索：「${mainKw} 可视化」`,
      subtitle: '用几何动画与直觉画面彻底打通抽象概念',
      url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(`3Blue1Brown ${mainKw} 可视化`)}&order=stow`,
      badge: '可视化直觉',
      accent: '#0fb5c8',
    },
  ]
}

const FORMULA_CLAUSE_BREAK = new Set([
  ',',
  '，',
  '。',
  ';',
  '；',
  ':',
  '：',
  '!',
  '！',
  '?',
  '？',
  '、',
  '\n',
  '\r',
  '=',
  '<',
  '>',
  '«',
  '»',
  '《',
  '》',
  '「',
  '」',
  '【',
  '】',
  '（',
  '）',
])
const FORMULA_BIN_OP = new Set(['+', '-', '*', '/', '·', '×', '÷'])
const FORMULA_MATH_FN_RE = /(?:^|[^a-zA-Z])(?:sin|cos|tan|cot|sec|csc|ln|log|exp|lim|d\/d[a-zA-Z])$/
const FORMULA_OUTER_CHAR_RE = /[a-zA-Z0-9_ΔδλμωΩπθσρ'′²³∫√|+\-*/^·×÷±.()[\]]/
const FORMULA_OPERAND_END_RE = /[a-zA-Z0-9_ΔδλμωΩπθσρ'′²³∫√|)\]]/
const FORMULA_CODE_RHS_RE =
  /^(?:true|false|none|null|undefined|nan|self|pass|return|break|continue|string|number|boolean|object|text|html|json|utf-8|stow|content)$/i
const FORMULA_CODE_LHS_RE =
  /^(?:type|mode|flag|order|style|class|width|height|color|title|name|href|src|lang|charset|keyword|search|status|result|value|index|count|total|retries|is_[a-z_]+|has_[a-z_]+)$/i
const FORMULA_PROSE_PAREN_STOP_RE = /^\((?:其中|单位|如图|见图|如上|如下|简称|例如|比如|即|注|约|略|当|若)\)$/

function isFormulaSpace(ch: string): boolean {
  return ch === ' ' || ch === '\t'
}

function stripUnmatchedLeadingClosers(text: string, openCh: string, closeCh: string): string {
  let depth = 0
  let lastUnmatched = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === openCh) depth++
    else if (text[i] === closeCh) {
      if (depth > 0) depth--
      else lastUnmatched = i
    }
  }
  return lastUnmatched !== -1 ? text.slice(lastUnmatched + 1).trim() : text
}

function scanFormulaLhs(text: string, eqIdx: number): string {
  const minIdx = Math.max(0, eqIdx - 48)
  let i = eqIdx - 1
  while (i >= minIdx && isFormulaSpace(text[i])) i--
  const end = i + 1
  let pDepth = 0
  let bDepth = 0
  let start = end

  while (i >= minIdx) {
    const ch = text[i]
    if (ch === '\n' || ch === '\r' || ch === '=') break
    if (ch === ')') {
      pDepth++
      start = i
      i--
      continue
    }
    if (ch === '(') {
      if (pDepth === 0) break
      pDepth--
      start = i
      i--
      continue
    }
    if (ch === ']') {
      bDepth++
      start = i
      i--
      continue
    }
    if (ch === '[') {
      if (bDepth === 0) break
      bDepth--
      start = i
      i--
      continue
    }

    if (pDepth > 0 || bDepth > 0) {
      if (/[，。；;：:！!？?\n\r=]/.test(ch)) break
      start = i
      i--
      continue
    }

    if (FORMULA_CLAUSE_BREAK.has(ch)) break
    if (isFormulaSpace(ch)) {
      let j = i
      while (j >= minIdx && isFormulaSpace(text[j])) j--
      if (j < minIdx) break
      const prevCh = text[j]
      const nextCollectedCh = text[start]
      // Never mutate `start` before validating `prevCh`; let the next loop iteration advance `start`
      if (FORMULA_BIN_OP.has(prevCh)) {
        i = j
        continue
      }
      if (FORMULA_BIN_OP.has(nextCollectedCh) && FORMULA_OPERAND_END_RE.test(prevCh)) {
        i = j
        continue
      }
      const prefixSlice = text.slice(Math.max(minIdx, j - 16), j + 1)
      if (FORMULA_MATH_FN_RE.test(prefixSlice) || /\blim\([^()=\n]{1,16}\)$/.test(prefixSlice)) {
        i = j
        continue
      }
      if (FORMULA_OPERAND_END_RE.test(prevCh) && text.slice(minIdx, j + 1).includes('∫')) {
        i = j
        continue
      }
      break
    }

    if (!FORMULA_OUTER_CHAR_RE.test(ch)) break
    start = i
    i--
  }

  let lhs = text.slice(start, end).trim()
  if (pDepth > 0) lhs = stripUnmatchedLeadingClosers(lhs, '(', ')')
  if (bDepth > 0) lhs = stripUnmatchedLeadingClosers(lhs, '[', ']')
  return lhs.replace(/^[,.;:，。；：+*/·×÷^\s]+|[,.;:，。；：+\-*/·×÷^\s]+$/g, '').trim()
}

function scanFormulaRhs(text: string, eqIdx: number): string {
  const maxIdx = Math.min(text.length, eqIdx + 58)
  let i = eqIdx + 1
  while (i < maxIdx && isFormulaSpace(text[i])) i++
  const start = i
  let pDepth = 0
  let bDepth = 0
  let end = start

  while (i < maxIdx) {
    const ch = text[i]
    if (ch === '\n' || ch === '\r' || ch === '=') break
    if (ch === '(') {
      // Stop before prose Chinese parenthetical annotations like `(稀释公式)` / `(其中k≠0)` / `(单位mol/L)`
      // while keeping valid 1-2 char chemical/physics subscripts like `c(标)` / `V(酸)` / `m(溶质)`.
      if (pDepth === 0 && bDepth === 0) {
        const restParen = text.slice(i, Math.min(text.length, i + 48))
        const closeRel = restParen.indexOf(')')
        const parenSegment = closeRel !== -1 ? restParen.slice(0, closeRel + 1) : restParen
        if (/[\u4e00-\u9fa5]/.test(parenSegment)) {
          const isShortSubscript =
            /^\([\u4e00-\u9fa5]{1,2}\)$/.test(parenSegment) && !FORMULA_PROSE_PAREN_STOP_RE.test(parenSegment)
          if (!isShortSubscript) break
        }
      }
      pDepth++
      end = i + 1
      i++
      continue
    }
    if (ch === ')') {
      if (pDepth === 0) break
      pDepth--
      end = i + 1
      i++
      continue
    }
    if (ch === '[') {
      bDepth++
      end = i + 1
      i++
      continue
    }
    if (ch === ']') {
      if (bDepth === 0) break
      bDepth--
      end = i + 1
      i++
      continue
    }

    if (pDepth > 0 || bDepth > 0) {
      if (/[，。；;：:！!？?\n\r=]/.test(ch)) break
      end = i + 1
      i++
      continue
    }

    if (FORMULA_CLAUSE_BREAK.has(ch)) break
    if (isFormulaSpace(ch)) {
      let j = i
      while (j < maxIdx && isFormulaSpace(text[j])) j++
      if (j >= maxIdx) break
      const nextCh = text[j]
      const prevCollected = text.slice(start, end)
      const prevCh = prevCollected[prevCollected.length - 1] || ''
      if (FORMULA_BIN_OP.has(prevCh) || prevCh === '±' || FORMULA_BIN_OP.has(nextCh)) {
        i = j
        continue
      }
      if (FORMULA_MATH_FN_RE.test(prevCollected) || /\blim\([^()=\n]{1,16}\)$/.test(prevCollected)) {
        i = j
        continue
      }
      const rest = text.slice(j, maxIdx)
      if (/^d[a-zA-Z](?![a-zA-Z])/.test(rest)) {
        i = j
        continue
      }
      // Support implicit multiplication across space (e.g. `f'(u) g'(x)`, `2x cos(x^2)`, `m c^2`) without swallowing prose
      if (
        FORMULA_OPERAND_END_RE.test(prevCh) &&
        (/^(?:sin|cos|tan|cot|sec|csc|ln|log|exp|sqrt)\s*[(\[]/.test(rest) ||
          /^(?:sin|cos|tan|cot|sec|csc|ln|log|exp)\s+[a-zA-Z0-9ΔδλμωΩπθσρ]/.test(rest) ||
          /^[a-zA-ZΔδλμωΩπθσρ]['′]{0,2}\([^()=\n]{1,16}\)/.test(rest) ||
          /^[a-zA-ZΔδλμωΩπθσρ]\d?(?:['′]|[\^_][a-zA-Z0-9({]|[²³])/.test(rest))
      ) {
        i = j
        continue
      }
      break
    }

    if (ch === '%' && pDepth === 0 && bDepth === 0) {
      // Do not silently drop `%` from bare percentage assignments like `p = 50%` (breaks KaTeX too)
      if (/^-?\d+(?:\.\d+)?$/.test(text.slice(start, end).trim())) return ''
      break
    }

    if (!FORMULA_OUTER_CHAR_RE.test(ch)) break
    end = i + 1
    i++
  }

  let rhs = text.slice(start, end).trim()
  if (pDepth > 0 || bDepth > 0) {
    // Locate the earliest unclosed `(` or `[` and trim cleanly before it (dropping broken factor like `g(` or `2(` too)
    const stack: number[] = []
    for (let k = 0; k < rhs.length; k++) {
      const c = rhs[k]
      if (c === '(' || c === '[') stack.push(k)
      else if ((c === ')' || c === ']') && stack.length > 0) stack.pop()
    }
    if (stack.length > 0) {
      let prefix = rhs.slice(0, stack[0])
      if (/[a-zA-Z0-9_'′]$/.test(prefix)) {
        prefix = prefix.replace(/[a-zA-Z0-9ΔδλμωΩπθσρ_'′]+$/, '')
      }
      rhs = prefix.trim()
    }
  }
  return rhs.replace(/[,.;:，。；：+\-*/·×÷^([\s]+$/g, '').trim()
}

function scoreExtractedFormula(lhs: string, rhs: string, full: string): number {
  let score = 0
  // Strongly prefer derivative / differential / integral equations (`dy/dx = ...`, `f'(x) = ...`, `∫ ... = ...`)
  if (/d\^?\d*[a-zA-Z]\/d[a-zA-Z]|d\/d[a-zA-Z]|['′]|∫/.test(lhs) || /['′]/.test(rhs)) {
    score += 38
  }
  // Prefer multi-term / operator expressions (`c1*V1 = c2*V2`, `ΔV = V2 - V1`, `a^2 + b^2 = c^2`)
  const opsL = (lhs.match(/[+\-*/^·×÷²³√]/g) || []).length
  const opsR = (rhs.match(/[+\-*/^·×÷²³√]/g) || []).length
  score += Math.min(3, opsL) * 14 + Math.min(4, opsR) * 12
  const parens = (full.match(/[([\]]/g) || []).length
  score += Math.min(6, parens) * 3
  if (/[ΔδλμωΩπθσρ∫√]/.test(full)) score += 10
  score += Math.min(full.length, 40) * 0.4
  // Down-rank trivial point assignments (`x = 0`, `V1 = 10`) or plain substitutions (`y = f(u)`) when richer equations exist
  if (/^[a-zA-Z]\d?$/.test(lhs) && /^-?\d+(?:\.\d+)?$/.test(rhs)) score -= 20
  if (/^[a-zA-Z]$/.test(lhs) && opsR === 0 && !/['′]/.test(rhs)) score -= 8
  return score
}

/**
 * Extracts the cleanest primary equation/formula from a courseware slide segment in O(n) time,
 * avoiding dangling comma fragments (e.g. `y = f(u), u`) and preferring complete derivative or
 * multi-term equations (e.g. `dy/dx = f'(u) · g'(x)`, `f'(x0)=0`, `c1*V1 = c2*V2`).
 */
export function extractPrimaryFormula(seg: string): string | undefined {
  const sanitized = seg.replace(/https?:\/\/\S+/gi, ' ')
  let best: string | undefined
  let bestScore = -Infinity

  for (let i = 1; i < sanitized.length - 1; i++) {
    if (sanitized[i] !== '=') continue
    const prev = sanitized[i - 1]
    const next = sanitized[i + 1]
    if (/[=!<>+\-*/:]/.test(prev) || next === '=' || next === '>') continue

    const lhs = scanFormulaLhs(sanitized, i)
    const rhs = scanFormulaRhs(sanitized, i)
    if (!lhs || !rhs) continue
    if (!/[a-zA-ZΔδλμωΩπθσρ]/.test(lhs)) continue
    if (!/[a-zA-Z0-9ΔδλμωΩπθσρ]/.test(rhs)) continue
    if (FORMULA_CODE_RHS_RE.test(rhs)) continue
    if (FORMULA_CODE_LHS_RE.test(lhs) && !/[+\-*/^·×÷²³()[\]]/.test(rhs)) continue
    if (/^[a-z]{5,}$/i.test(lhs) && /^[a-z]{4,}$/i.test(rhs)) continue

    const hadSpaceAroundEq = sanitized[i - 1] === ' ' || sanitized[i + 1] === ' '
    const candidate = `${lhs}${hadSpaceAroundEq ? ' = ' : '='}${rhs}`.replace(/\s+/g, ' ').trim()
    if (candidate.length < 3 || candidate.length > 64) continue

    let p = 0
    let b = 0
    let outerPipes = 0
    let balanced = true
    for (const ch of candidate) {
      if (ch === '(') p++
      else if (ch === ')') p--
      else if (ch === '[') b++
      else if (ch === ']') b--
      else if (ch === '|' && p === 0 && b === 0) outerPipes++
      if (p < 0 || b < 0) {
        balanced = false
        break
      }
    }
    if (!balanced || p !== 0 || b !== 0 || outerPipes % 2 !== 0) continue

    const sc = scoreExtractedFormula(lhs, rhs, candidate)
    if (sc > bestScore) {
      bestScore = sc
      best = candidate
    }
  }
  return best
}

function buildDeterministicLocalSummary(
  title: string,
  worldId: string,
  subject: string,
  rawText: string,
  fileKind: string,
): CoursewareSummaryArtifact {
  const cleanTitle = title.replace(/\.(pptx|pdf|docx|md|txt)$/i, '').trim() || `${subject}课件精讲`
  const keywords = extractCoursewareKeywords(cleanTitle, rawText, subject)

  // Split raw text into logical segments by slide markers or double newlines
  const rawSegments = rawText
    .split(/(?=【第\s*\d+\s*页】)|\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8)

  const usableSegments =
    rawSegments.length > 0
      ? rawSegments.slice(0, 4)
      : [
          `${cleanTitle}：聚焦 ${subject} 核心概念「${keywords.join('、')}」，建议结合公式推导与典型错因对照理解。`,
        ]

  const analogyPool = [
    '就像开车看仪表盘：别只盯着总路程，关键看当下的瞬时指针怎么拐弯',
    '就像做饭按菜谱下锅：先洗锅、再控火、最后尝咸淡，步骤颠倒味道就会全偏',
    '就像快递分拣流水线：贴错标签（比如把“空件”当成“0号件”）整条线都会乱套',
    '就像搭积木搭三角架：只放平木板一压就弯，拉出斜撑把压力拆开就能稳稳承重',
  ]

  const plainCards: PlainLanguageCard[] = usableSegments.map((seg, idx) => {
    const lines = seg.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    const rawHead = (lines[0] || '').replace(/^【第\s*\d+\s*页】/, '').trim()
    const concept = (rawHead.length >= 2 && rawHead.length <= 30 ? rawHead : keywords[idx] || `${subject}核心要点 ${idx + 1}`).slice(0, 30)
    const bodySentences = lines
      .join(' ')
      .replace(/^【第\s*\d+\s*页】/, '')
      .split(/[。！？!?;；]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4)

    const formalDefinition =
      bodySentences[0] || `本节聚焦「${concept}」的定义条件、数学/实验表达与适用边界。`

    // Pull out pitfall sentences if text mentions 易错/注意/禁止/严禁/切忌/不要
    const explicitPitfalls = bodySentences.filter((s) => /易错|注意|禁止|严禁|切忌|不要|忘记|偏高|偏低|误判|陷阱/.test(s))
    const pitfalls =
      explicitPitfalls.length > 0
        ? explicitPitfalls.slice(0, 2)
        : [
            `审题先看「${concept}」的前提条件是否满足，避免直接套公式掉进边界陷阱`,
            `算完/操作完顺手做一次反向验算或量纲/常识核对`,
          ]

    // Detect clean math/science equation safe for monospace & KaTeX rendering
    const detectedFormula = extractPrimaryFormula(seg)
    const plainTranslation =
      bodySentences.length > 1
        ? `说白了就是：${bodySentences[1]}——抓住主干逻辑，不要被专业术语吓住！`
        : `说白了就是：把「${concept}」拆成「先判断条件 → 再按步骤执行 → 最后验算闭环」三步，考试稳拿步骤分！`

    const shortConcept = truncateCleanly(concept, 12) || concept.slice(0, 8)
    const shortPitfall = truncateCleanly(pitfalls[0], 16) || truncateCleanly(pitfalls[0], 24) || '注意核查边界条件'
    const examMnemonic = `「先看条件再下手，${shortConcept}抓主线，${shortPitfall}」`

    return {
      concept,
      formalDefinition,
      plainTranslation,
      realLifeAnalogy: analogyPool[idx % analogyPool.length],
      examMnemonic,
      pitfalls,
      formulaLatex: detectedFormula,
    }
  })

  const podcastLines = [
    `哈喽同学，欢迎来到 60 秒课件大白话微播客！今天我们一起拆解《${cleanTitle}》。`,
    ...plainCards.map(
      (c, i) =>
        `第 ${i + 1} 个核心考点是「${c.concept}」。课本上说：${c.formalDefinition}。换成大白话：${c.plainTranslation}。你可以把它想象成：${c.realLifeAnalogy}。考试一定要避开这个坑：${c.pitfalls[0]}。`,
    ),
    `听完这几条，立刻去下方翻转费曼闪卡自测一遍，或者一键导入游戏工坊把它变成小游戏玩一遍，记忆会牢固三倍！`,
  ]

  const flashcards: FeynmanFlashcard[] = plainCards.map((c, idx) => ({
    id: `fc-${idx + 1}`,
    frontQuestion: `如果让你用 1 句大白话给没学过${subject}的室友讲清楚「${c.concept}」，你怎么说？它最容易踩什么坑？`,
    backAnswer: `大白话：${c.plainTranslation}\n避坑要点：${c.pitfalls.join('；')}\n考前口诀：${c.examMnemonic}`,
    feynmanPrompt: `试着合上讲义，举一个生活例子解释「${c.concept}」为什么成立。`,
  }))

  return {
    id: `cw-${Date.now().toString(36)}`,
    title: cleanTitle,
    worldId,
    subject,
    fileKind,
    sourceEngine: 'local_engine',
    plainCards,
    podcastScript: podcastLines.join('\n'),
    flashcards,
    extractedKeywords: keywords,
    externalLinks: buildExternalExplanationLinks(subject, keywords, cleanTitle),
    curatedInstructors: CURATED_INSTRUCTORS_BY_WORLD[worldId] || CURATED_INSTRUCTORS_BY_WORLD.axiom,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
}

function tryParseJsonFromLlm(raw: string): Record<string, unknown> | null {
  try {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
    const candidate = fenced ? fenced[1] : raw
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start === -1 || end <= start) return null
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function summarizeCourseware(input: {
  title: string
  worldId: string
  subject: string
  rawText: string
  fileKind: string
}): Promise<CoursewareSummaryArtifact> {
  const localBase = buildDeterministicLocalSummary(
    input.title,
    input.worldId,
    input.subject,
    input.rawText,
    input.fileKind,
  )

  let finalArtifact: CoursewareSummaryArtifact = localBase

  // 1. Try Teammate B's lightweight backend endpoint first
  try {
    const res = await api.summarizeCoursewareWithAi({
      title: input.title,
      subject: input.subject,
      rawText: input.rawText.slice(0, 12000),
      fileType: input.fileKind,
    })
    if (res && Array.isArray(res.plainCards) && res.plainCards.length > 0) {
      const kw =
        Array.isArray(res.extractedKeywords) && res.extractedKeywords.length > 0
          ? res.extractedKeywords
          : localBase.extractedKeywords
      finalArtifact = {
        ...localBase,
        title: res.title || localBase.title,
        sourceEngine: 'backend_ai',
        plainCards: res.plainCards,
        podcastScript: res.podcastScript || localBase.podcastScript,
        flashcards:
          Array.isArray(res.flashcards) && res.flashcards.length > 0
            ? res.flashcards.map((f, i) => ({ ...f, id: `fc-b-${i}` }))
            : localBase.flashcards,
        extractedKeywords: kw,
        externalLinks: buildExternalExplanationLinks(input.subject, kw, res.title || localBase.title),
      }
    }
  } catch {
    // Backend endpoint offline / 404 -> fall through to Tier 2 BYO AI or Tier 3 local engine
  }

  // 2. Graceful fallback to optional user-entered BYO OpenAI-compatible API Key (also handles 200-empty backend responses!)
  if (finalArtifact.sourceEngine === 'local_engine' && isByoAiReady() && input.rawText.trim().length >= 12) {
    const llmText = await callByoChatCompletion(
      [
        {
          role: 'system',
          content:
            '你是高校金牌助教，擅长把晦涩课件翻译成「说人话」大白话解读。请严格输出 JSON，包含字段：plainCards([{concept,formalDefinition,plainTranslation,realLifeAnalogy,examMnemonic,pitfalls:[string]}]), podcastScript(string, 200字以内口语播客), flashcards([{frontQuestion,backAnswer,feynmanPrompt}]), extractedKeywords([string])。不要输出多余解释。',
        },
        {
          role: 'user',
          content: `学科：${input.subject}\n课件标题：${input.title}\n课件正文：\n${input.rawText.slice(0, 6500)}`,
        },
      ],
      { temperature: 0.45, maxTokens: 1800 },
    )
    const parsed = llmText ? tryParseJsonFromLlm(llmText) : null
    if (parsed && Array.isArray(parsed.plainCards) && parsed.plainCards.length > 0) {
      const kw = Array.isArray(parsed.extractedKeywords)
        ? (parsed.extractedKeywords as string[]).filter((s) => typeof s === 'string').slice(0, 6)
        : localBase.extractedKeywords
      finalArtifact = {
        ...localBase,
        sourceEngine: 'byo_ai',
        plainCards: parsed.plainCards as PlainLanguageCard[],
        podcastScript:
          typeof parsed.podcastScript === 'string' && parsed.podcastScript.trim()
            ? parsed.podcastScript
            : localBase.podcastScript,
        flashcards:
          Array.isArray(parsed.flashcards) && parsed.flashcards.length > 0
            ? (parsed.flashcards as Array<{ frontQuestion: string; backAnswer: string; feynmanPrompt: string }>).map(
                (f, i) => ({ ...f, id: `fc-byo-${i}` }),
              )
            : localBase.flashcards,
        extractedKeywords: kw,
        externalLinks: buildExternalExplanationLinks(input.subject, kw, localBase.title),
      }
    }
  }

  // Auto-archive into archivedNotes so courseQaEngine.ts retrieves it immediately!
  saveArchivedNote({
    title: `[${finalArtifact.subject}课件] ${finalArtifact.title}`,
    keyPoints: finalArtifact.plainCards.map((c) => ({
      heading: c.concept,
      formulaLatex: c.formulaLatex || '',
      summary: `${c.plainTranslation}（类比：${c.realLifeAnalogy}）`,
      commonTrap: c.pitfalls[0] || c.examMnemonic,
    })),
    suggestedProblems: [],
    notice: `由多格式课件精讲工坊提炼（${finalArtifact.sourceEngine === 'local_engine' ? '本地离线引擎' : 'AI 辅助总结，须经师生核验'}），已自动接入课程问答检索。`,
  })

  saveCoursewareArtifact(finalArtifact)
  return finalArtifact
}

export function loadSavedCoursewareArtifacts(): CoursewareSummaryArtifact[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY_SAVED_ARTIFACTS)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CoursewareSummaryArtifact[]) : []
  } catch {
    return []
  }
}

export function saveCoursewareArtifact(item: CoursewareSummaryArtifact): CoursewareSummaryArtifact[] {
  const existing = loadSavedCoursewareArtifacts().filter((x) => x.title !== item.title)
  const next = [item, ...existing].slice(0, 8)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(KEY_SAVED_ARTIFACTS, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  return next
}

export function clearCoursewareArtifacts(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY_SAVED_ARTIFACTS)
  } catch {
    // ignore
  }
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Exports a self-contained printable A4 HTML Courseware Plain-Language Study Sheet.
 */
export function exportCoursewareStudySheetHtml(artifact: CoursewareSummaryArtifact): string {
  const cardsHtml = artifact.plainCards
    .map(
      (c, i) => `
      <div class="card">
        <div class="card-title">${i + 1}. ${escHtml(c.concept)}</div>
        <div class="row"><span class="tag tag-formal">课本原义</span><span>${escHtml(c.formalDefinition)}</span></div>
        <div class="row"><span class="tag tag-plain">说人话翻译</span><strong>${escHtml(c.plainTranslation)}</strong></div>
        <div class="row"><span class="tag tag-analogy">生活类比</span><span>${escHtml(c.realLifeAnalogy)}</span></div>
        <div class="row"><span class="tag tag-mem">考前口诀</span><span>${escHtml(c.examMnemonic)}</span></div>
        <div class="pitfall">⚠ 避坑清单：${c.pitfalls.map(escHtml).join(' ｜ ')}</div>
      </div>`,
    )
    .join('')

  const flashHtml = artifact.flashcards
    .map(
      (f, i) => `
      <li style="margin:6px 0;">
        <strong>Q${i + 1}：${escHtml(f.frontQuestion)}</strong><br/>
        <span style="color:#334155;">参考要点：${escHtml(f.backAnswer.replace(/\n/g, ' / '))}</span>
      </li>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${escHtml(artifact.title)} · 大白话课件学习单</title>
<style>
  @page { size: A4; margin: 15mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0f172a; max-width: 820px; margin: 0 auto; padding: 24px; line-height: 1.65; }
  .head { border-bottom: 2px solid #0891b2; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; background: #f8fafc; page-break-inside: avoid; }
  .card-title { font-size: 15px; font-weight: 800; color: #0e7490; margin-bottom: 6px; }
  .row { font-size: 13px; margin: 4px 0; }
  .tag { display: inline-block; font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px; margin-right: 6px; }
  .tag-formal { background: #e2e8f0; color: #334155; }
  .tag-plain { background: #ccfbf1; color: #0f766e; }
  .tag-analogy { background: #fef3c7; color: #92400e; }
  .tag-mem { background: #ede9fe; color: #6d28d9; }
  .pitfall { margin-top: 6px; padding: 6px 10px; border-radius: 7px; background: #fff1f2; color: #be123c; font-size: 12px; font-weight: 600; }
  h2 { font-size: 15px; margin: 18px 0 8px; border-left: 3px solid #0891b2; padding-left: 8px; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div style="font-size:11px;font-weight:700;color:#0891b2;">数理棋局 · 课件大白话精讲学习单（${escHtml(artifact.subject)}）</div>
      <h1 style="margin:4px 0 2px;font-size:20px;">${escHtml(artifact.title)}</h1>
      <div style="font-size:12px;color:#64748b;">核心关键词：${escHtml(artifact.extractedKeywords.join(' · '))} ｜ 整理时间：${escHtml(artifact.createdAt)}</div>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:7px 14px;border-radius:8px;border:none;background:#0891b2;color:#fff;font-weight:700;cursor:pointer;">打印 / 存为 PDF</button>
  </div>
  <h2>一、「说人话」大白话解读卡</h2>
  ${cardsHtml}
  <h2>二、费曼自测问答卡</h2>
  <ol style="font-size:12.5px;padding-left:20px;">${flashHtml}</ol>
  <div style="margin-top:20px;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:11.5px;color:#92400e;">
    合规提示：本学习单用于辅助理解与考前自测，AI/算法归纳内容须以教材与任课教师讲授为准。
  </div>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `大白话学习单-${artifact.title.slice(0, 14)}-${stamp}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return a.download
}
