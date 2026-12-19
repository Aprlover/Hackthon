/**
 * 万象游戏工坊 (Game Forge — Inspired by HKUDS/Game-Anything, Req 1 / A2)
 * Core loop:
 *   1-sentence topic (or import from Courseware / Wrong Notebook)
 *   -> 1-round guided Q&A (4 knowledge-in-rules mechanics + art style + difficulty)
 *   -> Dual Engine playable preview:
 *      - Engine A: Deterministic rule-compiled Canvas DSL game (100% offline, live editable, iterative)
 *      - Engine B: AI freeform single-file HTML5 game running in `<iframe sandbox="allow-scripts">`
 *                  (STRICTLY NO `allow-same-origin`!) with postMessage score bridge & natural-language iteration
 *   -> Save to personal library, export `AXIOM-GAME:` share code, 1-click publish to TeaHouse!
 */

import { api } from '../api'
import { callByoChatCompletion, isByoAiReady } from './aiClientConfig'

export type GameMechanicId = 'order_duel' | 'param_balance' | 'forensics_scan' | 'sop_sim'
export type GameArtStyleId = 'cyber_neon' | 'parchment_codex' | 'lab_glass' | 'pixel_arcade'
export type GameDifficultyId = 'beginner' | 'standard' | 'master'

export interface DslDuelRound {
  prompt: string
  leftLabel: string
  rightLabel: string
  /** 'left' means left is faster/earlier/higher/correct according to ruleHint */
  winner: 'left' | 'right'
  ruleReason: string
}

export interface DslBalanceSpec {
  paramALabel: string
  paramBLabel: string
  targetZoneLabel: string
  targetA: [number, number]
  targetB: [number, number]
  formulaText: string
  successReason: string
  lowAHint: string
  highAHint: string
  badBHint: string
}

export interface DslForensicsClue {
  id: string
  label: string
  x: number
  y: number
  isFault: boolean
  inspectHint: string // Neutral forensic evidence (never spoilers!)
  verdictReason: string
}

export interface DslSopStep {
  id: string
  label: string
  safeOrder: number
  hazardWarning: string
  doneNote: string
}

export interface GameDslSpec {
  objective: string
  ruleBanner: string
  speedFactor: number
  duelRounds?: DslDuelRound[]
  balanceSpec?: DslBalanceSpec
  forensicsClues?: DslForensicsClue[]
  sopSteps?: DslSopStep[]
}

export interface ForgedGameItem {
  id: string
  title: string
  worldId: string
  subject: string
  topicPrompt: string
  templateId: GameMechanicId
  artStyle: GameArtStyleId
  difficulty: GameDifficultyId
  engineMode: 'canvas_dsl' | 'ai_html5'
  htmlSource?: 'backend_ai' | 'byo_ai' | 'local_synth'
  dslSpec: GameDslSpec
  htmlCode?: string
  iterationHistory: string[]
  bestScore?: number
  playCount: number
  createdAt: string
}

const STORAGE_KEY = 'axiom_v6_forged_games'

export const GAME_MECHANIC_META: Array<{
  id: GameMechanicId
  name: string
  tag: string
  desc: string
}> = [
  {
    id: 'order_duel',
    name: '顺序 / 复杂度对决',
    tag: '知识即判定规则',
    desc: '卡牌沿轨道疾驰而下，必须在撞击前按学科规律（复杂度/先后/强弱/大小）精准决断拦截',
  },
  {
    id: 'param_balance',
    name: '参数动态平衡仪',
    tag: '实时曲线调控',
    desc: '拖动两个耦合变量滑块，实时观察波形/平衡态变化并稳住目标稳态区间',
  },
  {
    id: 'forensics_scan',
    name: '线索鉴证扫描镜',
    tag: '自主排查谬误',
    desc: '在画布上移动扫描镜观察中性线索，依靠学科知识揪出隐藏谬误或漏洞',
  },
  {
    id: 'sop_sim',
    name: '分步实验操作台',
    tag: '真实违规反馈',
    desc: '按严格规范顺序操作实验步骤，跳过或错序操作将触发真实误差/安全事故推演',
  },
]

export const GAME_ART_STYLE_META: Array<{
  id: GameArtStyleId
  name: string
  bg: string
  accent: string
  secondary: string
}> = [
  { id: 'cyber_neon', name: '赛博霓虹', bg: '#06111f', accent: '#22d3ee', secondary: '#a855f7' },
  { id: 'parchment_codex', name: '羊皮典籍', bg: '#1c150c', accent: '#f59e0b', secondary: '#fde68a' },
  { id: 'lab_glass', name: '晶莹实验室', bg: '#071916', accent: '#10b981', secondary: '#38bdf8' },
  { id: 'pixel_arcade', name: '复古街机', bg: '#150921', accent: '#f43f5e', secondary: '#facc15' },
]

export const SAMPLE_FORGE_PROMPTS: Array<{
  subject: string
  worldId: string
  prompt: string
  templateId: GameMechanicId
}> = [
  {
    subject: 'Python',
    worldId: 'cybermatrix',
    prompt: '帮我做一款练习算法时间复杂度大小对比（O(1)、O(log n)、O(n)、O(n log n)、O(n²)）的快节奏判定游戏',
    templateId: 'order_duel',
  },
  {
    subject: '化学',
    worldId: 'elementia',
    prompt: '合成氨工业勒夏特列平衡调控：调节温度与压强使氨气产率进入最佳经济稳态带',
    templateId: 'param_balance',
  },
  {
    subject: '数学',
    worldId: 'axiom',
    prompt: '微积分导数与极限高频陷阱鉴证：在演算草稿里找出 2 处伪推导（如加减等价替换、漏乘内层导数）',
    templateId: 'forensics_scan',
  },
  {
    subject: '生物',
    worldId: 'eden',
    prompt: 'PCR 基因扩增实验标准热循环操作台：变性 → 退火 → 延伸严格按顺序执行',
    templateId: 'sop_sim',
  },
]

export function detectSubjectFromPrompt(prompt: string): { worldId: string; subject: string } {
  const p = prompt.toLowerCase()
  if (/微积分|导数|积分|极限|函数|概率|线代|矩阵|数学/.test(p)) return { worldId: 'axiom', subject: '数学' }
  if (/物理|力学|电磁|抛体|能量|牛顿|电路|光学/.test(p)) return { worldId: 'entropy', subject: '物理' }
  if (/化学|滴定|酸碱|平衡|氧化|还原|有机|反应|合成氨|ph/.test(p)) return { worldId: 'elementia', subject: '化学' }
  if (/python|算法|复杂度|数据结构|代码|循环|递归|排序|栈|队列|图/.test(p)) return { worldId: 'cybermatrix', subject: 'Python' }
  if (/英语|单词|词根|从句|语法|时态|阅读|长难句/.test(p)) return { worldId: 'babel', subject: '英语' }
  if (/历史|朝代|史料|革命|近代|古代|条约|文明/.test(p)) return { worldId: 'chronos', subject: '历史' }
  if (/生物|基因|dna|pcr|细胞|显微镜|质壁|生态|光合|呼吸/.test(p)) return { worldId: 'eden', subject: '生物' }
  if (/地理|等高线|洋流|气候|季风|板块|经纬/.test(p)) return { worldId: 'terra', subject: '地理' }
  if (/建筑|桁架|结构|力学|桥梁|抗震|采光/.test(p)) return { worldId: 'ark', subject: '建筑学' }
  return { worldId: 'axiom', subject: '通识学科' }
}

const TITLE_BRACKET_PAIRS: Record<string, string> = {
  '(': ')',
  '（': '）',
  '[': ']',
  '【': '】',
  '{': '}',
  '「': '」',
  '『': '』',
  '《': '》',
  '“': '”',
  '‘': '’',
}
const TITLE_CLOSING_BRACKETS = new Set(Object.values(TITLE_BRACKET_PAIRS))

/**
 * Truncates text cleanly by code point count without leaving unclosed trailing
 * parentheses/brackets/quotes, interleaved/crossed brackets, or dangling punctuation.
 */
export function truncateCleanly(text: string, maxLen: number): string {
  const normalized = text.trim().replace(/\s+/g, ' ')
  if (!normalized || maxLen <= 0) return ''
  const allChars = Array.from(normalized)
  const wasTruncated = allChars.length > maxLen
  let chars = allChars.slice(0, maxLen)
  let trimmedUnclosedBracket = false

  // Iteratively enforce strict LIFO bracket balance and strip unclosed openers / stray closers
  for (let pass = 0; pass <= maxLen; pass++) {
    const stack: Array<{ open: string; close: string; idx: number }> = []
    const strayClosers = new Set<number>()
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]
      if (TITLE_BRACKET_PAIRS[ch]) {
        stack.push({ open: ch, close: TITLE_BRACKET_PAIRS[ch], idx: i })
      } else if (TITLE_CLOSING_BRACKETS.has(ch)) {
        if (stack.length > 0 && stack[stack.length - 1].close === ch) {
          stack.pop()
        } else {
          strayClosers.add(i)
        }
      }
    }

    if (strayClosers.size > 0) {
      chars = chars.filter((_, idx) => !strayClosers.has(idx))
      continue
    }

    if (stack.length > 0) {
      const first = stack[0]
      const prefix = chars.slice(0, first.idx).join('')
      const prefixWordCount = (prefix.match(/[a-zA-Z0-9\u4e00-\u9fa5]/g) || []).length
      if (prefixWordCount >= 2) {
        let trimmed = prefix
        if (first.open === '(' || first.open === '（') {
          trimmed = trimmed.replace(/[、，,;/·\s]+[a-zA-Z0-9_'′]{1,6}$/, '')
        }
        chars = Array.from(trimmed)
        trimmedUnclosedBracket = true
        continue
      }
      // Unclosed opener right at the start (e.g. `《很长的标题...` or `(((测试`): drop that opener and re-check
      if (first.idx === 0 || (first.open !== '(' && first.open !== '（')) {
        chars = chars.filter((_, idx) => idx !== first.idx)
        continue
      }
      // Short 1-char function call truncated at start like `O(n log `: strip `O(` rather than producing `On log`
      chars = chars.slice(first.idx + 1)
      trimmedUnclosedBracket = true
      continue
    }
    break
  }

  let out = chars.join('')

  // Handle odd ASCII double-quotes caused by truncation mid-quote
  const quoteCount = (out.match(/"/g) || []).length
  if (quoteCount % 2 === 1) {
    const lastQ = out.lastIndexOf('"')
    const prefix = out.slice(0, lastQ)
    const prefixWordCount = (prefix.match(/[a-zA-Z0-9\u4e00-\u9fa5]/g) || []).length
    out = prefixWordCount >= 2 ? prefix : out.replace(/"/g, '')
  }

  // Trim dangling trailing punctuation / connectors (preserving balanced closing brackets)
  out = out.replace(/[，。！？、；：,.;:!?·•\-—–~|/\\+\s]+$/u, '').trim()
  if (wasTruncated || trimmedUnclosedBracket) {
    out = out.replace(/(?:[\s)\]）】」』》])[与和及或]$/u, (m) => m.slice(0, 1)).trim()
  }
  return out.replace(/[，。！？、；：,.;:!?·•\-—–~|/\\+\s]+$/u, '').trim()
}

function splitAtTopLevelClause(text: string): string {
  const stack: string[] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (TITLE_BRACKET_PAIRS[ch]) {
      stack.push(TITLE_BRACKET_PAIRS[ch])
    } else if (TITLE_CLOSING_BRACKETS.has(ch)) {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop()
      }
    } else if (stack.length === 0 && /[，。！？]/.test(ch)) {
      return text.slice(0, i).trim()
    }
  }
  return text.trim()
}

const GENERIC_COLON_PREFIX_RE =
  /^(?:python|english|math|physics|chemistry|biology|history|geography|高等数学|微积分|线代|线性代数|概率论|大学物理|分析化学|有机化学|无机化学|物理|化学|数学|生物|英语|历史|地理|建筑学?|通识学科)(?:复习|实验课?|专题|课程|练习|精讲|备考|冲刺|基础|入门)?$/i

/**
 * Derives a clean, concise topic title fragment from a free-form user prompt.
 */
export function deriveShortGameTopic(cleanPrompt: string, maxLen = 18): string {
  let s = cleanPrompt
    .trim()
    .replace(
      /^(?:(?:请)?(?:帮我)?(?:做一款|做一个|制作一款|制作一个|生成一款|生成一个)|我想学|练习|把课件|关于)+\s*/u,
      '',
    )
    .replace(/^[，。！？、；：,.;:!?\s]+/u, '')
    .trim()

  // Unwrap leading `《课件标题》...` so outer `《学科 · ...》` never nests double book quotes
  const bookTitleMatch = s.match(/^《([^《》]{2,})》/)
  if (bookTitleMatch) {
    s = bookTitleMatch[1].trim()
  }

  s = splitAtTopLevelClause(s)

  const colonIdx = s.search(/[：:]/)
  if (colonIdx > 0) {
    const before = s.slice(0, colonIdx).trim()
    const after = s.slice(colonIdx + 1).trim()
    if (after && GENERIC_COLON_PREFIX_RE.test(before)) {
      s = after
    } else if (Array.from(s).length > maxLen && Array.from(before).length >= 5) {
      s = before
    }
  }

  return truncateCleanly(s, maxLen)
}

/**
 * Engine A — Deterministic Rule-Compiled Canvas DSL Generator.
 * Always works 100% offline with authentic discipline knowledge baked directly into game rules.
 */
export function compileDeterministicGame(input: {
  topicPrompt: string
  subject?: string
  worldId?: string
  templateId: GameMechanicId
  artStyle: GameArtStyleId
  difficulty: GameDifficultyId
  seedKeywords?: string[]
}): ForgedGameItem {
  const detected = detectSubjectFromPrompt(input.topicPrompt)
  const worldId = input.worldId || detected.worldId
  const subject = input.subject || detected.subject
  const cleanPrompt = input.topicPrompt.trim() || `${subject}核心考点实战演练`
  const speedFactor = input.difficulty === 'beginner' ? 0.8 : input.difficulty === 'master' ? 1.35 : 1.0

  const shortTopic = deriveShortGameTopic(cleanPrompt, 18)
  const title = `《${subject} · ${shortTopic || '知识熔炉'}》`

  let dslSpec: GameDslSpec

  if (input.templateId === 'order_duel') {
    const isAlgo = /复杂度|算法|排序|python|o\(/i.test(cleanPrompt)
    const isMath = worldId === 'axiom'
    const isHistory = worldId === 'chronos'
    const rounds: DslDuelRound[] = isAlgo
      ? [
          {
            prompt: '数据规模 n=10⁶ 时，哪一项增长更慢（运行更快）？',
            leftLabel: 'O(log n) 二分查找',
            rightLabel: 'O(n) 线性扫描',
            winner: 'left',
            ruleReason: '对数阶 O(log₂10⁶)≈20 步，远快于百万级线性扫描 O(n)',
          },
          {
            prompt: '大规模数组排序，哪一项时间复杂度更优？',
            leftLabel: 'O(n²) 冒泡排序',
            rightLabel: 'O(n log n) 归并排序',
            winner: 'right',
            ruleReason: '分治归并排序 O(n log n) 在大数据量下碾压平方阶 O(n²)',
          },
          {
            prompt: '哈希表查键 vs 有序数组二分，哪一项平均更快？',
            leftLabel: 'O(1) 哈希表定位',
            rightLabel: 'O(log n) 二分定位',
            winner: 'left',
            ruleReason: '理想哈希映射常数时间 O(1) 直接命中槽位',
          },
          {
            prompt: '指数爆炸警报！哪一项随 n 增大耗时增长更温和？',
            leftLabel: 'O(n³) 矩阵乘法',
            rightLabel: 'O(2ⁿ) 暴力子集枚举',
            winner: 'left',
            ruleReason: '多项式阶 O(n³) 渐进增速远慢于指数阶 O(2ⁿ)',
          },
        ]
      : isMath
        ? [
            {
              prompt: 'x → +∞ 时，哪一个函数增长速度更快（更高阶无穷大）？',
              leftLabel: 'eˣ 指数函数',
              rightLabel: 'x¹⁰⁰ 幂函数',
              winner: 'left',
              ruleReason: '增长阶铁律：指数函数 eˣ 永远压制任意高次幂函数 xⁿ',
            },
            {
              prompt: '分部积分 ∫u dv 中，按「反对幂指三」谁应优先设为 u？',
              leftLabel: 'ln x (对数函数)',
              rightLabel: 'sin x (三角函数)',
              winner: 'left',
              ruleReason: '对数函数求导变为 1/x 极大化简，优先留作 u；三角函数易凑进 dv',
            },
            {
              prompt: 'x → 0 时，哪一个是更高阶无穷小（更早趋近 0）？',
              leftLabel: '1 - cos x',
              rightLabel: 'sin x',
              winner: 'left',
              ruleReason: '1 - cos x ~ x²/2 为二阶无穷小，比一阶的 sin x ~ x 更快归零',
            },
            {
              prompt: '复合函数求导 [sin(x²)]\' 哪一个才是完整导数？',
              leftLabel: 'cos(x²)',
              rightLabel: '2x·cos(x²)',
              winner: 'right',
              ruleReason: '链式法则必须外导乘内导，内层 x² 的导数 2x 绝不可遗漏',
            },
          ]
        : isHistory
          ? [
              {
                prompt: '按历史发生先后排序，哪一项发生得更早？',
                leftLabel: '北宋毕昇泥活字 (1041)',
                rightLabel: '古登堡金属活字 (1450)',
                winner: 'left',
                ruleReason: '北宋庆历年间毕昇发明活字印刷早于欧洲约四百年',
              },
              {
                prompt: '哪一历史转折发生得更早？',
                leftLabel: '哥伦布大交换 (1492)',
                rightLabel: '瓦特改良蒸汽机 (1769)',
                winner: 'left',
                ruleReason: '新航路开辟推动全球作物交流与资本原始积累，早于工业革命',
              },
              {
                prompt: '按制度演进时间，哪一项更早出现？',
                leftLabel: '商鞅变法废井田',
                rightLabel: '隋唐科举取士制',
                winner: 'left',
                ruleReason: '战国时期商鞅变法奠定郡县基础，早于隋唐科举制近千年',
              },
            ]
          : [
              {
                prompt: `结合「${shortTopic}」，哪一项描述更符合${subject}核心规律？`,
                leftLabel: '先验前提边界再套用规律',
                rightLabel: '忽略适用条件直接套结论',
                winner: 'left',
                ruleReason: '任何学科定律均有明确适用边界，先查前提是避坑第一步',
              },
              {
                prompt: `在「${shortTopic}」推理中，哪一项属于可靠实证？`,
                leftLabel: '仅凭单一特例推广到全部',
                rightLabel: '控制变量并交叉核验数据',
                winner: 'right',
                ruleReason: '控制单一变量与多组复核才能避免以偏概全',
              },
              {
                prompt: `面对「${shortTopic}」复杂综合题，哪一策略更稳健？`,
                leftLabel: '拆解主干因果再逐层验证',
                rightLabel: '背诵孤立数字死记硬背',
                winner: 'left',
                ruleReason: '抓住核心因果链可举一反三迁移至新题境',
              },
            ]

    dslSpec = {
      objective: `根据「${truncateCleanly(cleanPrompt, 34) || shortTopic || subject}」的知识判定规则，在倒计时内选出正确一方击碎误差护盾！`,
      ruleBanner: `${subject}知识即规则 · 连续答对触发连击加速`,
      speedFactor,
      duelRounds: rounds,
    }
  } else if (input.templateId === 'param_balance') {
    const isChem = worldId === 'elementia' || /合成氨|化学平衡|勒夏特列|温度|压强/.test(cleanPrompt)
    const isBio = worldId === 'eden' || /酶|生态|种群|光合/.test(cleanPrompt)
    dslSpec = {
      objective: `调节两个关键参数滑块，令「${shortTopic}」动态系统曲线收敛于目标稳态绿带！`,
      ruleBanner: `${subject}耦合参数调控 · 偏离区间触发实时反馈`,
      speedFactor,
      balanceSpec: isChem
        ? {
            paramALabel: '反应温度 T (℃)',
            paramBLabel: '反应压强 P (MPa)',
            targetZoneLabel: '合成氨经济最优稳态带 (450~500℃, 20~30MPa)',
            targetA: [48, 66],
            targetB: [56, 78],
            formulaText: 'N₂ + 3H₂ ⇌ 2NH₃  ΔH < 0（放热、体积减小）',
            successReason: '兼顾铁触媒活性温度与高压正向移动，达到速率与产率双重最优！',
            lowAHint: '温度偏低虽利于放热平衡右移，但铁触媒活性不足导致反应速率过慢！',
            highAHint: '温度过高使放热反应平衡逆向移动，NH₃ 平衡产率大幅下降！',
            badBHint: '压强需兼顾正反应体积减小趋势与设备承压成本，请调整压强滑块进入平衡区。',
          }
        : isBio
          ? {
              paramALabel: '环境温度 / 光照',
              paramBLabel: '底物浓度 / pH',
              targetZoneLabel: '酶促反应 / 生态高效稳态带',
              targetA: [45, 65],
              targetB: [50, 72],
              formulaText: 'v = Vmax · [S] / (Km + [S]) · f(T, pH)',
              successReason: '酶空间构象保持最佳活性且底物充足，催化效率进入稳态峰区！',
              lowAHint: '温度偏低导致分子动能不足，反应速率缓慢。',
              highAHint: '温度过高破坏蛋白质空间结构，酶发生不可逆变性失活！',
              badBHint: '酸碱度或底物浓度偏离最适区间，酶活性中心结合受阻。',
            }
          : {
              paramALabel: `${subject}主控变量 X`,
              paramBLabel: `${subject}约束变量 Y`,
              targetZoneLabel: `「${shortTopic}」目标平衡稳态区`,
              targetA: [46, 68],
              targetB: [48, 70],
              formulaText: 'Equilibrium: ΔError(X, Y) → 0',
              successReason: `成功捕捉「${shortTopic}」的耦合稳态窗口，曲线波动收敛！`,
              lowAHint: '主控变量 X 偏低，系统驱动力不足，请适度调高观察波形收敛。',
              highAHint: '主控变量 X 过载，系统出现超调振荡，请回调至稳态带。',
              badBHint: '约束变量 Y 尚未与主控变量匹配，观察双曲线交汇处继续微调。',
            },
    }
  } else if (input.templateId === 'forensics_scan') {
    const isMath = worldId === 'axiom'
    const clues: DslForensicsClue[] = isMath
      ? [
          {
            id: 'c1',
            label: 'lim (sin x - x)/x³ = lim (x - x)/x³ = 0',
            x: 0.28,
            y: 0.34,
            isFault: true,
            inspectHint: '检档线索：此处在减法结构中直接做了 sin x ~ x 替换',
            verdictReason: '✕ 典型伪推导！加减法中低阶项相消时禁止直接等价无穷小替换，正解为 -1/6',
          },
          {
            id: 'c2',
            label: "d/dx [sin(x²)] = cos(x²)",
            x: 0.72,
            y: 0.34,
            isFault: true,
            inspectHint: '检档线索：复合函数外层已求导，核查是否遗漏内层 g\'(x)',
            verdictReason: '✕ 典型漏乘！链式法则须补乘内层导数 2x，正解为 2x·cos(x²)',
          },
          {
            id: 'c3',
            label: '∫_{-a}^{a} x³ cos x dx = 0',
            x: 0.28,
            y: 0.68,
            isFault: false,
            inspectHint: '检档线索：核查积分区间对称性与被积函数奇偶性',
            verdictReason: '✓ 推导严谨：奇函数与偶函数乘积为奇函数，对称区间定积分为 0',
          },
          {
            id: 'c4',
            label: "(uv)' = u'v + uv'",
            x: 0.72,
            y: 0.68,
            isFault: false,
            inspectHint: '检档线索：核查乘积求导莱布尼茨基本法则',
            verdictReason: '✓ 推导严谨：两函数乘积求导展开两项之和完全正确',
          },
        ]
      : [
          {
            id: 'f1',
            label: `${input.seedKeywords?.[0] || subject}：跳过边界校验直接输出结论`,
            x: 0.28,
            y: 0.34,
            isFault: true,
            inspectHint: '线索档案：核查该步骤是否省略了关键前提或控制变量',
            verdictReason: '✕ 逻辑漏洞！忽略边界条件与控制变量会导致系统性偏差',
          },
          {
            id: 'f2',
            label: '用单次未复核样本宣称全域达标',
            x: 0.72,
            y: 0.34,
            isFault: true,
            inspectHint: '线索档案：核查样本覆盖尺度与结论范围是否一致',
            verdictReason: '✕ 尺度谬误！局部单次样本绝不能等价于全局结论',
          },
          {
            id: 'f3',
            label: '记录原始读数并独立交叉验算',
            x: 0.28,
            y: 0.68,
            isFault: false,
            inspectHint: '线索档案：核查是否保留了可追溯的原始数据链',
            verdictReason: '✓ 规范实证：保留原始观测与独立验算是科学可靠基础',
          },
          {
            id: 'f4',
            label: `${input.seedKeywords?.[1] || '核心原理'}：按因果链逐层核对`,
            x: 0.72,
            y: 0.68,
            isFault: false,
            inspectHint: '线索档案：核查因果方向与依据是否完整',
            verdictReason: '✓ 推导可靠：逐层因果核对有效避免直觉陷阱',
          },
        ]

    dslSpec = {
      objective: `移动扫描镜查验 4 份档案线索，点击揪出隐藏在「${shortTopic}」中的 2 处错误！`,
      ruleBanner: '扫描镜仅给中性线索不剧透 · 亲自用学科原理判伪',
      speedFactor,
      forensicsClues: clues,
    }
  } else {
    const isBioPcr = worldId === 'eden' || /pcr|扩增|基因/i.test(cleanPrompt)
    const steps: DslSopStep[] = isBioPcr
      ? [
          {
            id: 's1',
            label: '94℃ 高温变性（DNA 双链解旋）',
            safeOrder: 0,
            hazardWarning: '未先高温解链，引物无法与模板单链结合！',
            doneNote: '✓ 双链氢键断裂，模板单链暴露',
          },
          {
            id: 's2',
            label: '55℃ 低温退火（引物互补配对）',
            safeOrder: 1,
            hazardWarning: '顺序错误！必须先变性解链，且在聚合延伸前完成引物退火结合！',
            doneNote: '✓ 上下游引物精准锚定目标序列',
          },
          {
            id: 's3',
            label: '72℃ 中温延伸（Taq 酶合成新链）',
            safeOrder: 2,
            hazardWarning: '引物尚未结合就启动延伸，Taq 酶无法找到 3\'-OH 起始端！',
            doneNote: '✓ Taq DNA 聚合酶沿 5\'→3\' 方向完成指数扩增',
          },
          {
            id: 's4',
            label: '琼脂糖凝胶电泳鉴定产物条带',
            safeOrder: 3,
            hazardWarning: '扩增循环尚未完成，电泳泳道将为空白无条带！',
            doneNote: '✓ 紫外成像出现清晰目标长度荧光条带',
          },
        ]
      : [
          {
            id: 's1',
            label: `核查「${shortTopic}」仪器气密性与前提条件`,
            safeOrder: 0,
            hazardWarning: '跳过前置检查直接操作会引入不可逆系统误差！',
            doneNote: '✓ 初始基准与安全前置条件校验完毕',
          },
          {
            id: 's2',
            label: `校准核心基准变量并采集初读数`,
            safeOrder: 1,
            hazardWarning: '请先完成前置检查后再进行核心变量校准！',
            doneNote: '✓ 原始观测数据已无偏差采集',
          },
          {
            id: 's3',
            label: `按规范控制速率执行主反应 / 核心推演`,
            safeOrder: 2,
            hazardWarning: '变量尚未校准就执行核心步骤，结果将失真！',
            doneNote: '✓ 核心状态转换达成稳定终点',
          },
          {
            id: 's4',
            label: `完成末读数反向验算与误差归档`,
            safeOrder: 3,
            hazardWarning: '主流程未完成，无法进行最终验算与归档！',
            doneNote: '✓ 数据核验通过，实验规范闭环达成',
          },
        ]

    dslSpec = {
      objective: `严格遵循「${shortTopic}」规范顺序依次执行 4 项关键操作，零失误通关！`,
      ruleBanner: '错序操作将即时触发真实实验误差 / 事故推演',
      speedFactor,
      sopSteps: steps,
    }
  }

  return {
    id: `fg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    worldId,
    subject,
    topicPrompt: cleanPrompt,
    templateId: input.templateId,
    artStyle: input.artStyle,
    difficulty: input.difficulty,
    engineMode: 'canvas_dsl',
    dslSpec,
    iterationHistory: [`初版生成：${cleanPrompt}`],
    playCount: 0,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
}

/**
 * Natural-language iterative refinement on Engine A deterministic DSL games!
 */
export function refineDeterministicGame(game: ForgedGameItem, tweakPrompt: string): ForgedGameItem {
  const t = tweakPrompt.trim()
  if (!t) return game
  let next: ForgedGameItem = {
    ...game,
    // Invalidate cached Engine B HTML5 so switching back to Engine B reflects the latest iteration!
    htmlCode: undefined,
    dslSpec: {
      ...game.dslSpec,
      duelRounds: game.dslSpec.duelRounds ? [...game.dslSpec.duelRounds] : undefined,
      forensicsClues: game.dslSpec.forensicsClues ? [...game.dslSpec.forensicsClues] : undefined,
      sopSteps: game.dslSpec.sopSteps ? [...game.dslSpec.sopSteps] : undefined,
    },
    iterationHistory: [...game.iterationHistory, `迭代微调：${t}`].slice(-8),
  }

  if (/加难|加速|快一点|硬核|困难|大师/.test(t)) {
    next.difficulty = 'master'
    next.dslSpec.speedFactor = Math.min(1.6, (next.dslSpec.speedFactor || 1) + 0.25)
  } else if (/简单|慢一点|新手|放慢/.test(t)) {
    next.difficulty = 'beginner'
    next.dslSpec.speedFactor = Math.max(0.65, (next.dslSpec.speedFactor || 1) - 0.2)
  }

  if (/霓虹|赛博|暗黑/.test(t)) next.artStyle = 'cyber_neon'
  else if (/古风|羊皮|典籍|历史/.test(t)) next.artStyle = 'parchment_codex'
  else if (/实验|清新|玻璃|科学/.test(t)) next.artStyle = 'lab_glass'
  else if (/像素|街机|复古/.test(t)) next.artStyle = 'pixel_arcade'

  // If user requests adding a custom question/rule for duel mode
  if (next.templateId === 'order_duel' && /加一题|增加|补充|加入/.test(t)) {
    const cleanAdd = t.replace(/^.*?(加一题|增加|补充|加入)[：: ]*/u, '').trim() || '结合自定义考点做出准确判断'
    next.dslSpec.duelRounds = [
      ...(next.dslSpec.duelRounds || []),
      {
        prompt: `自定义加试：${truncateCleanly(cleanAdd, 32) || '结合自定义考点做出准确判断'}`,
        leftLabel: '遵循严格定义与边界条件',
        rightLabel: '凭直觉跳过验证步骤',
        winner: 'left',
        ruleReason: `针对你补充的要求「${truncateCleanly(cleanAdd, 24) || '自定义考点'}」，坚持严谨边界验证才能稳拿高分`,
      },
    ]
  }

  next.dslSpec.ruleBanner = `${next.subject} · 已按「${truncateCleanly(t, 18) || '最新微调'}」迭代更新`
  return next
}

/**
 * Generates a standalone self-contained single-file HTML5 Canvas game (Engine B local synthesizer fallback)
 * that communicates score back via `window.parent.postMessage({ type: 'AXIOM_GAME_RESULT', ... }, '*')`.
 * Always executed inside `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`).
 */
export function synthesizeStandaloneHtml5Game(game: ForgedGameItem): string {
  const styleMeta = GAME_ART_STYLE_META.find((s) => s.id === game.artStyle) || GAME_ART_STYLE_META[0]
  const safeTitle = game.title.replace(/</g, '&lt;')
  const safeDataJson = JSON.stringify({
    title: game.title,
    subject: game.subject,
    templateId: game.templateId,
    bg: styleMeta.bg,
    accent: styleMeta.accent,
    secondary: styleMeta.secondary,
    speed: game.dslSpec.speedFactor || 1,
    objective: game.dslSpec.objective,
    ruleBanner: game.dslSpec.ruleBanner,
    duelRounds: game.dslSpec.duelRounds || [],
    balanceSpec: game.dslSpec.balanceSpec || null,
    forensicsClues: game.dslSpec.forensicsClues || [],
    sopSteps: game.dslSpec.sopSteps || [],
  }).replace(/<\/script/gi, '<\\/script')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  *{box-sizing:border-box;user-select:none}
  body{margin:0;padding:10px;background:${styleMeta.bg};color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;display:flex;flex-direction:column;gap:8px;min-height:100vh}
  .hud{display:flex;justify-content:space-between;align-items:center;font-size:12px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);padding:7px 10px;border-radius:10px;gap:8px}
  canvas{width:100%;height:196px;border-radius:12px;border:1px solid ${styleMeta.accent}66;background:#040812;display:block;touch-action:none}
  .q{font-size:12.5px;font-weight:700;text-align:center;color:#fef08a;min-height:18px;line-height:1.4}
  .controls{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .controls.full{grid-template-columns:1fr}
  button{padding:9px 8px;border-radius:10px;border:1px solid ${styleMeta.accent}88;background:${styleMeta.accent}22;color:#fff;font-weight:700;font-size:11.5px;cursor:pointer;text-align:center}
  button:disabled{opacity:0.4;cursor:default}
  button:active:not(:disabled){transform:scale(0.97)}
  .slider-row{display:flex;flex-direction:column;gap:3px;font-size:11px;background:rgba(255,255,255,0.05);padding:6px 8px;border-radius:9px}
  .slider-row input{width:100%;accent-color:${styleMeta.accent}}
  .msg{font-size:11.5px;padding:7px 10px;border-radius:9px;background:rgba(255,255,255,0.06);min-height:30px;line-height:1.45}
</style>
</head>
<body>
  <div class="hud">
    <strong id="t" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></strong>
    <span id="stat">得分 <b id="sc">0</b></span>
  </div>
  <canvas id="cv"></canvas>
  <div class="q" id="q"></div>
  <div class="controls" id="ctl"></div>
  <div class="msg" id="msg"></div>
<script>
const CFG = ${safeDataJson};
document.getElementById('t').textContent = CFG.title;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const qEl = document.getElementById('q');
const ctlEl = document.getElementById('ctl');
const msgEl = document.getElementById('msg');
const statEl = document.getElementById('stat');

let done = false, score = 0, combo = 0, flash = 0;

function report(sc, maxSc, summary){
  window.parent.postMessage({type:'AXIOM_GAME_RESULT',score:sc,maxScore:maxSc,summary:summary}, '*');
}

function renderReplay(maxSc, summary){
  done = true;
  ctlEl.className = 'controls';
  ctlEl.innerHTML = '';
  const b1 = document.createElement('button');
  b1.textContent = '再玩一局';
  b1.onclick = () => initMode();
  const b2 = document.createElement('button');
  b2.textContent = '同步战绩';
  b2.onclick = () => report(score, maxSc, summary);
  ctlEl.append(b1, b2);
  report(score, maxSc, summary);
}

// Mode states
let duelIdx = 0, blockY = 0.14;
let paramA = 26, paramB = 80;
let lens = {x: 0.5, y: 0.5}, foundFaults = [];
let sopDone = [], sopMistakes = 0;

function initMode(){
  done = false; score = 0; combo = 0; flash = 0;
  duelIdx = 0; blockY = 0.14;
  paramA = 26; paramB = 80;
  lens = {x: 0.5, y: 0.5}; foundFaults = [];
  sopDone = []; sopMistakes = 0;
  msgEl.textContent = CFG.objective;

  if(CFG.templateId === 'sop_sim' && CFG.sopSteps.length > 0){
    const orderIdx = [2, 0, 3, 1].filter(i => i < CFG.sopSteps.length);
    for(let i=0;i<CFG.sopSteps.length;i++){ if(!orderIdx.includes(i)) orderIdx.push(i); }
    qEl.textContent = '分步实验操作台：请按规范顺序依次点击执行步骤';
    statEl.innerHTML = '进度 <b id="sc">0/' + CFG.sopSteps.length + '</b>';
    ctlEl.className = 'controls';
    ctlEl.innerHTML = '';
    orderIdx.forEach(i => {
      const st = CFG.sopSteps[i];
      const b = document.createElement('button');
      b.textContent = st.label;
      b.dataset.sid = st.id;
      b.onclick = () => {
        if(done || sopDone.includes(st.id)) return;
        if(st.safeOrder === sopDone.length){
          sopDone.push(st.id);
          b.disabled = true;
          b.textContent = '✓ ' + st.label;
          flash = 1;
          statEl.innerHTML = '进度 <b>' + sopDone.length + '/' + CFG.sopSteps.length + '</b>';
          if(sopDone.length >= CFG.sopSteps.length){
            score = Math.max(60, 100 - sopMistakes * 15);
            qEl.textContent = '★ 实验 SOP 规范完成！得分 ' + score + '/100';
            msgEl.textContent = st.doneNote + '（全程失误 ' + sopMistakes + ' 次）';
            renderReplay(100, 'HTML5 实验 SOP 通关，得分 ' + score);
          } else {
            msgEl.textContent = st.doneNote;
          }
        } else {
          sopMistakes++;
          flash = -1;
          msgEl.textContent = '⚠ 违规预警：' + st.hazardWarning;
        }
      };
      ctlEl.appendChild(b);
    });
  } else if(CFG.templateId === 'param_balance' && CFG.balanceSpec){
    const bs = CFG.balanceSpec;
    qEl.textContent = bs.formulaText;
    statEl.innerHTML = '目标：<b>双波形收敛至绿带</b>';
    ctlEl.className = 'controls';
    ctlEl.innerHTML = '';
    const mkSlider = (label, initV, onCh) => {
      const box = document.createElement('div');
      box.className = 'slider-row';
      const top = document.createElement('div');
      top.style.display = 'flex'; top.style.justifyContent = 'space-between';
      const valSp = document.createElement('b'); valSp.textContent = initV + '%';
      top.append(document.createTextNode(label), valSp);
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = '10'; inp.max = '95'; inp.value = String(initV);
      inp.oninput = () => { const v = Number(inp.value); valSp.textContent = v + '%'; onCh(v); };
      box.append(top, inp);
      return box;
    };
    ctlEl.append(
      mkSlider(bs.paramALabel, paramA, v => { paramA = v; }),
      mkSlider(bs.paramBLabel, paramB, v => { paramB = v; })
    );
    const lockBtn = document.createElement('button');
    lockBtn.style.gridColumn = 'span 2';
    lockBtn.textContent = '锁定稳态参数核验';
    lockBtn.onclick = () => {
      const okA = paramA >= bs.targetA[0] && paramA <= bs.targetA[1];
      const okB = paramB >= bs.targetB[0] && paramB <= bs.targetB[1];
      if(okA && okB){
        score = 100; flash = 1;
        qEl.textContent = '★ 稳态参数校准达标！';
        msgEl.textContent = bs.successReason;
        renderReplay(100, 'HTML5 参数平衡校准满分通关');
      } else {
        flash = -1;
        msgEl.textContent = paramA < bs.targetA[0] ? bs.lowAHint : paramA > bs.targetA[1] ? bs.highAHint : bs.badBHint;
      }
    };
    ctlEl.appendChild(lockBtn);
  } else if(CFG.templateId === 'forensics_scan' && CFG.forensicsClues.length > 0){
    const totalF = CFG.forensicsClues.filter(c => c.isFault).length;
    qEl.textContent = '在画布移动扫描镜观察线索，直接点击卡片揪出 ' + totalF + ' 处漏洞！';
    statEl.innerHTML = '已揪出 <b>0/' + totalF + '</b>';
    ctlEl.className = 'controls full';
    ctlEl.innerHTML = '';
    const rst = document.createElement('button');
    rst.textContent = '重置扫描镜';
    rst.onclick = () => initMode();
    ctlEl.appendChild(rst);
  } else {
    // order_duel
    loadDuelRound();
  }
}

function loadDuelRound(){
  const rounds = CFG.duelRounds;
  if(duelIdx >= rounds.length){
    qEl.textContent = '★ 沙箱挑战完成！最终得分 ' + score + '/' + (rounds.length * 100);
    renderReplay(rounds.length * 100, 'HTML5 沙箱通关，得分 ' + score);
    return;
  }
  const r = rounds[duelIdx];
  statEl.innerHTML = '得分 <b>' + score + '</b> · 连击 <b>' + combo + '</b>';
  qEl.textContent = '第 ' + (duelIdx + 1) + '/' + rounds.length + ' 题：' + r.prompt;
  ctlEl.className = 'controls';
  ctlEl.innerHTML = '';
  const bl = document.createElement('button');
  bl.textContent = '◀ ' + r.leftLabel;
  bl.onclick = () => chooseDuel('left');
  const br = document.createElement('button');
  br.textContent = r.rightLabel + ' ▶';
  br.onclick = () => chooseDuel('right');
  ctlEl.append(bl, br);
  blockY = 0.14;
}

function chooseDuel(side){
  if(done) return;
  const r = CFG.duelRounds[duelIdx];
  if(side === r.winner){ combo++; score += 100; flash = 1; msgEl.textContent = '✓ 击破！' + r.ruleReason; }
  else { combo = 0; flash = -1; msgEl.textContent = '✕ 规则误判：' + r.ruleReason; }
  duelIdx++; loadDuelRound();
}

cv.addEventListener('pointermove', (e) => {
  if(CFG.templateId !== 'forensics_scan') return;
  const rect = cv.getBoundingClientRect();
  lens.x = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
  lens.y = Math.max(0.12, Math.min(0.88, (e.clientY - rect.top) / rect.height));
});

cv.addEventListener('pointerdown', (e) => {
  if(CFG.templateId !== 'forensics_scan' || done) return;
  const rect = cv.getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  lens.x = Math.max(0.08, Math.min(0.92, px / rect.width));
  lens.y = Math.max(0.12, Math.min(0.88, py / rect.height));
  const cardW = Math.min(138, rect.width * 0.43), cardH = 38;
  const totalF = CFG.forensicsClues.filter(c => c.isFault).length;
  for(const c of CFG.forensicsClues){
    const cx = c.x * rect.width, cy = c.y * rect.height;
    if(Math.abs(px - cx) <= cardW / 2 + 6 && Math.abs(py - cy) <= cardH / 2 + 6){
      if(c.isFault){
        if(!foundFaults.includes(c.id)){
          foundFaults.push(c.id); flash = 1;
          statEl.innerHTML = '已揪出 <b>' + foundFaults.length + '/' + totalF + '</b>';
          if(foundFaults.length >= totalF){
            score = 100;
            qEl.textContent = '★ 全部漏洞已揪出！';
            msgEl.textContent = c.verdictReason;
            renderReplay(100, 'HTML5 线索鉴证全部零漏检通关');
          } else { msgEl.textContent = c.verdictReason; }
        }
      } else { flash = -1; msgEl.textContent = '误判！' + c.verdictReason; }
      return;
    }
  }
});

let last = performance.now();
function loop(now){
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const w = cv.clientWidth || 320, h = cv.clientHeight || 196;
  if(cv.width !== w * 2){ cv.width = w * 2; cv.height = h * 2; }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.fillStyle = '#050b16'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = CFG.accent + '22';
  for(let x = 0; x < w; x += 28){ ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }

  if(CFG.templateId === 'sop_sim'){
    const total = Math.max(1, CFG.sopSteps.length);
    const gap = (w * 0.74) / Math.max(1, total - 1);
    const sx0 = w * 0.13, cy = h * 0.52;
    ctx.strokeStyle = CFG.accent + '44'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx0, cy); ctx.lineTo(sx0 + gap * (total - 1), cy); ctx.stroke();
    CFG.sopSteps.forEach((st, idx) => {
      const sx = sx0 + idx * gap;
      const isDone = sopDone.includes(st.id);
      ctx.fillStyle = isDone ? '#10b981' : '#0f172a';
      ctx.strokeStyle = isDone ? '#6ee7b7' : CFG.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, cy, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isDone ? '#04120e' : '#fff'; ctx.font = '800 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText(isDone ? '✓' : '?', sx, cy + 4);
      ctx.fillStyle = isDone ? '#6ee7b7' : '#94a3b8'; ctx.font = '600 8.5px system-ui';
      ctx.fillText(isDone ? st.label.slice(0, 7) : '待执行 #' + (idx + 1), sx, cy + 32);
    });
  } else if(CFG.templateId === 'param_balance' && CFG.balanceSpec){
    const bs = CFG.balanceSpec;
    const padX = 20, padY = 24, gw = w - 40, gh = h - 38;
    const bTop = padY + gh * 0.32, bH = gh * 0.36;
    ctx.fillStyle = 'rgba(16,185,129,0.16)'; ctx.strokeStyle = 'rgba(52,211,153,0.7)';
    ctx.setLineDash([4, 4]); ctx.fillRect(padX, bTop, gw, bH); ctx.strokeRect(padX, bTop, gw, bH); ctx.setLineDash([]);
    const mapCurve = (val, target, col, phase) => {
      const mid = (target[0] + target[1]) / 2, half = Math.max(4, (target[1] - target[0]) / 2);
      const norm = (val - mid) / half; // inside [-1, 1] => visually inside green band!
      const center = Math.max(0.1, Math.min(0.9, 0.5 + norm * 0.14));
      const amp = Math.abs(norm) <= 1 ? 0.03 : Math.min(0.18, 0.04 + (Math.abs(norm) - 1) * 0.05);
      ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath();
      for(let i = 0; i <= 60; i++){
        const u = i / 60, x = padX + u * gw;
        const y = padY + gh * (1 - Math.max(0.06, Math.min(0.94, center + Math.sin(u * Math.PI * 5 - now * 0.004 + phase) * amp)));
        if(i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    mapCurve(paramA, bs.targetA, CFG.accent, 0);
    mapCurve(paramB, bs.targetB, CFG.secondary, 1.8);
  } else if(CFG.templateId === 'forensics_scan'){
    const lx = lens.x * w, ly = lens.y * h, lr = 44;
    const cardW = Math.min(138, w * 0.43), cardH = 36;
    CFG.forensicsClues.forEach(c => {
      const cx = c.x * w, cy = c.y * h, fd = foundFaults.includes(c.id);
      ctx.fillStyle = fd ? 'rgba(239,68,68,0.24)' : 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = fd ? '#ef4444' : CFG.accent + '66'; ctx.lineWidth = fd ? 2 : 1.2;
      ctx.beginPath(); ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = fd ? '#fca5a5' : '#fff'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(c.label.slice(0, 18), cx, cy + 3);
    });
    ctx.save(); ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = CFG.accent + '28'; ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    CFG.forensicsClues.forEach(c => {
      const cx = Math.max(62, Math.min(w - 62, c.x * w)), cy = c.y * h;
      ctx.fillStyle = '#fef08a'; ctx.font = '700 8.5px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(c.inspectHint.slice(0, 22), cx, cy - cardH / 2 - 5);
    });
    ctx.restore();
    ctx.strokeStyle = CFG.accent; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.strokeStyle = '#f43f5e88'; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(0, h - 22); ctx.lineTo(w, h - 22); ctx.stroke(); ctx.setLineDash([]);
    if(!done && CFG.duelRounds[duelIdx]){
      blockY += dt * 0.062 * CFG.speed;
      if(blockY >= 0.84){
        combo = 0; flash = -1;
        msgEl.textContent = '⏱ 超时坠落！' + CFG.duelRounds[duelIdx].ruleReason;
        duelIdx++; loadDuelRound();
      } else {
        const r = CFG.duelRounds[duelIdx], py = blockY * (h - 32);
        ctx.fillStyle = CFG.accent + '28'; ctx.strokeStyle = CFG.accent; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(12, py, w / 2 - 18, 44, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = CFG.secondary + '28'; ctx.strokeStyle = CFG.secondary;
        ctx.beginPath(); ctx.roundRect(w / 2 + 6, py, w / 2 - 18, 44, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '700 10.5px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(r.leftLabel.slice(0, 14), 12 + (w / 2 - 18) / 2, py + 26);
        ctx.fillText(r.rightLabel.slice(0, 14), w / 2 + 6 + (w / 2 - 18) / 2, py + 26);
      }
    } else {
      ctx.fillStyle = '#34d399'; ctx.font = '800 15px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('★ 挑战结束 · 得分 ' + score, w / 2, h / 2);
    }
  }
  if(Math.abs(flash) > 0.02){
    ctx.fillStyle = flash > 0 ? 'rgba(16,185,129,' + (flash * 0.22) + ')' : 'rgba(244,63,94,' + (-flash * 0.22) + ')';
    ctx.fillRect(0, 0, w, h); flash *= 0.86;
  }
  requestAnimationFrame(loop);
}
initMode();
requestAnimationFrame(loop);
</script>
</body>
</html>`
}

/**
 * Engine B — AI Freeform Single-File HTML5 Generator with graceful 3-tier fallback:
 * 1) Backend Teammate B `POST /api/ai/generate-game`
 * 2) Optional user-entered BYO OpenAI-compatible API
 * 3) Local HTML5 Sandbox Synthesizer (always succeeds offline!)
 */
export async function generateHtml5GameVariant(
  game: ForgedGameItem,
  refinementPrompt?: string,
): Promise<ForgedGameItem> {
  // 1. Try Backend Teammate B endpoint
  try {
    const res = await api.generateGameWithAi({
      topicPrompt: game.topicPrompt,
      subject: game.subject,
      templateId: game.templateId,
      artStyle: game.artStyle,
      difficulty: game.difficulty,
      refinementPrompt,
      previousHtml: game.htmlCode,
    })
    if (res?.htmlCode && /<html|<canvas|<script/i.test(res.htmlCode)) {
      return {
        ...game,
        title: res.title || game.title,
        engineMode: 'ai_html5',
        htmlSource: 'backend_ai',
        htmlCode: res.htmlCode,
        iterationHistory: refinementPrompt
          ? [...game.iterationHistory, `HTML5 AI 迭代：${refinementPrompt}`].slice(-8)
          : game.iterationHistory,
      }
    }
  } catch {
    // gracefully fall through
  }

  // 2. Try BYO OpenAI-compatible API if configured by user
  if (isByoAiReady()) {
    const html = await callByoChatCompletion(
      [
        {
          role: 'system',
          content:
            '你是教育 HTML5 小游戏工程师。请只输出完整可运行的单文件 HTML5 代码（<!doctype html>...</html>），无外链 CDN，内置 Canvas 2D 交互，将知识点直接做成游戏规则而非枯燥选择题；通关时调用 window.parent.postMessage({type:"AXIOM_GAME_RESULT",score,maxScore,summary},"*")。不要输出 Markdown 以外的多余文字。',
        },
        {
          role: 'user',
          content: refinementPrompt
            ? `请基于主题「${game.topicPrompt}」（学科：${game.subject}）生成或改进单文件 HTML5 互动小游戏。用户迭代要求：${refinementPrompt}`
            : `请为主题「${game.topicPrompt}」（学科：${game.subject}，机制：${game.templateId}，风格：${game.artStyle}，难度：${game.difficulty}）制作单文件 HTML5 互动学习小游戏。`,
        },
      ],
      { temperature: 0.6, maxTokens: 3200 },
    )
    if (html) {
      const fenced = html.match(/```html\s*([\s\S]*?)```/i)
      const extracted = (fenced ? fenced[1] : html).trim()
      if (/<html|<body|<canvas/i.test(extracted)) {
        return {
          ...game,
          engineMode: 'ai_html5',
          htmlSource: 'byo_ai',
          htmlCode: extracted,
          iterationHistory: refinementPrompt
            ? [...game.iterationHistory, `BYO AI 迭代：${refinementPrompt}`].slice(-8)
            : game.iterationHistory,
        }
      }
    }
  }

  // 3. Zero-config local HTML5 sandbox synthesizer (guaranteed playable!)
  const refinedBase = refinementPrompt ? refineDeterministicGame(game, refinementPrompt) : game
  return {
    ...refinedBase,
    engineMode: 'ai_html5',
    htmlSource: 'local_synth',
    htmlCode: synthesizeStandaloneHtml5Game(refinedBase),
  }
}

// ===== Persistence & AXIOM-GAME Share Code =====

export function loadForgedGames(): ForgedGameItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ForgedGameItem[]) : []
  } catch {
    return []
  }
}

export function saveForgedGame(game: ForgedGameItem): ForgedGameItem[] {
  const existing = loadForgedGames().filter((g) => g.id !== game.id)
  const next = [game, ...existing].slice(0, 16)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // strip htmlCode on oldest entries if quota tight
      try {
        const slim = next.map((g, idx) => (idx > 3 ? { ...g, htmlCode: undefined } : g))
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slim))
      } catch {
        // ignore
      }
    }
  }
  return next
}

export function deleteForgedGame(id: string): ForgedGameItem[] {
  const next = loadForgedGames().filter((g) => g.id !== id)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  return next
}

export function encodeGameForgeCode(game: ForgedGameItem): string {
  const payload = {
    t: game.title,
    w: game.worldId,
    s: game.subject,
    p: game.topicPrompt,
    m: game.templateId,
    a: game.artStyle,
    d: game.difficulty,
    spec: game.dslSpec,
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  let bin = ''
  bytes.forEach((b) => {
    bin += String.fromCharCode(b)
  })
  return `AXIOM-GAME:${btoa(bin)}`
}

export function decodeGameForgeCode(rawCode: string): ForgedGameItem {
  const cleaned = rawCode.trim()
  const idx = cleaned.indexOf('AXIOM-GAME:')
  if (idx === -1) {
    throw new Error('口令格式不正确，请粘贴以 AXIOM-GAME: 开头的工坊游戏口令')
  }
  const b64 = cleaned.slice(idx + 'AXIOM-GAME:'.length).replace(/\s+/g, '')
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  const obj = JSON.parse(new TextDecoder().decode(bytes)) as {
    t?: string
    w?: string
    s?: string
    p?: string
    m?: GameMechanicId
    a?: GameArtStyleId
    d?: GameDifficultyId
    spec?: GameDslSpec
  }
  if (!obj.t || !obj.spec) {
    throw new Error('游戏口令内容不完整，无法解析')
  }
  return {
    id: `fg-imp-${Date.now().toString(36)}`,
    title: truncateCleanly(obj.t, 36) || '自制学科小游戏',
    worldId: obj.w || 'axiom',
    subject: obj.s || '通识学科',
    topicPrompt: obj.p || obj.t,
    templateId: obj.m || 'order_duel',
    artStyle: obj.a || 'cyber_neon',
    difficulty: obj.d || 'standard',
    engineMode: 'canvas_dsl',
    dslSpec: obj.spec,
    iterationHistory: ['从同学口令导入'],
    playCount: 0,
    createdAt: '刚刚导入',
  }
}

export function clearForgedGames(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
