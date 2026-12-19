/**
 * 万象游戏工坊 (Game Forge — Inspired by HKUDS/Game-Anything, Req 1 / A2 + Radical v6.1 Upgrade)
 * Core loop:
 *   1-sentence topic (or import from Courseware / Wrong Notebook)
 *   -> 1-round guided Q&A (5 knowledge-in-rules mechanics incl. live Terminal Runner + art style + difficulty)
 *   -> Dual Engine playable preview:
 *      - Engine A: AI-compiled JSON DSL -> High-craft Arcade Canvas 2D Engine (3s structured JSON, 95%+ reliability,
 *                  zero generic boilerplate; honest offline notice if topic is outside built-in subject packs!)
 *      - Engine B: AI freeform single-file HTML5 game in `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`)
 *                  with automatic runtime `window.onerror` capture & 1-click AI auto-repair!
 *   -> Save to personal library, export `AXIOM-GAME:` share code, 1-click publish to TeaHouse!
 */

import { api } from '../api'
import { callByoChatCompletion, isByoAiReady } from './aiClientConfig'

export type GameMechanicId =
  | 'terminal_lab'
  | 'order_duel'
  | 'param_balance'
  | 'forensics_scan'
  | 'sop_sim'

export type GameArtStyleId = 'cyber_neon' | 'parchment_codex' | 'lab_glass' | 'pixel_arcade'
export type GameDifficultyId = 'beginner' | 'standard' | 'master'

export interface DslTerminalOption {
  code: string
  actualOutput: string
  isCorrect: boolean
  explanation: string
}

export interface DslTerminalTask {
  missionTitle: string
  codeTemplate: string // Uses `____` placeholder for the live interactive slot
  expectedOutput: string
  options: DslTerminalOption[]
}

export interface DslDuelRound {
  prompt: string
  leftLabel: string
  rightLabel: string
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
  terminalTasks?: DslTerminalTask[]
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
  dslSource?: 'backend_ai' | 'byo_ai' | 'builtin_pack' | 'custom_manual' | 'offline_unmatched'
  htmlSource?: 'backend_ai' | 'byo_ai' | 'local_synth'
  /** True when offline & no authentic local knowledge pack matches user's niche prompt (NEVER emits generic filler!) */
  isOfflineUnmatched?: boolean
  dslSpec: GameDslSpec
  htmlCode?: string
  /** Optional 16:9 cover image captured from gameplay canvas or uploaded by creator */
  coverDataUrl?: string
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
    id: 'terminal_lab',
    name: '代码 / 表达式终端实操',
    tag: '实时运行比对',
    desc: '在仿真实终端里拼装语句/参数（如 print sep/end、公式），点击运行实时看真实输出与差异排查',
  },
  {
    id: 'order_duel',
    name: '顺序 / 复杂度对决',
    tag: '知识即判定规则',
    desc: '卡牌沿轨道疾驰而下，必须在撞击护盾前按学科规律（复杂度/先后/大小/语法）精准拦截',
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
    desc: '在画布上移动扫描镜观察中性线索，依靠学科知识揪出隐藏谬误或代码 Bug',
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
    prompt: '教我 Python 中 print() 打印的用法：掌握 sep 分隔符、end 结尾、f-string 格式化与转义字符',
    templateId: 'terminal_lab',
  },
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
    prompt: '微积分导数与极限高频陷阱鉴证：在演算草稿里找出 2 处伪推导（加减等价替换、漏乘内层导数）',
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
  if (/python|print|打印|算法|复杂度|数据结构|代码|循环|递归|排序|列表|切片|字典|字符串|f-string|def\s|lambda/.test(p)) {
    return { worldId: 'cybermatrix', subject: 'Python' }
  }
  if (/微积分|导数|积分|极限|极值|拐点|函数|概率|线代|矩阵|行列式|数学/.test(p)) return { worldId: 'axiom', subject: '数学' }
  if (/物理|力学|电磁|抛体|能量|牛顿|电路|欧姆|光学/.test(p)) return { worldId: 'entropy', subject: '物理' }
  if (/化学|滴定|酸碱|平衡|氧化|还原|有机|反应|合成氨|ph|溶液|离子/.test(p)) return { worldId: 'elementia', subject: '化学' }
  if (/英语|单词|词根|从句|语法|时态|阅读|长难句|定语/.test(p)) return { worldId: 'babel', subject: '英语' }
  if (/历史|朝代|史料|革命|近代|古代|条约|文明|北宋|唐宋/.test(p)) return { worldId: 'chronos', subject: '历史' }
  if (/生物|基因|dna|pcr|细胞|显微镜|质壁|生态|光合|呼吸|酶/.test(p)) return { worldId: 'eden', subject: '生物' }
  if (/地理|等高线|洋流|气候|季风|板块|经纬/.test(p)) return { worldId: 'terra', subject: '地理' }
  if (/建筑|桁架|结构|桥梁|抗震|采光|梁柱/.test(p)) return { worldId: 'ark', subject: '建筑学' }
  return { worldId: 'axiom', subject: '通识学科' }
}

/** Auto-recommends the most pedagogically fitting game mechanic for a user's natural-language prompt! */
export function recommendMechanicForPrompt(prompt: string, worldId?: string): GameMechanicId {
  const p = prompt.toLowerCase()
  if (/print|打印|输出|语法|代码|切片|循环|列表|字典|f-string|sql|格式|转义|表达式/.test(p)) {
    return 'terminal_lab'
  }
  if (/pcr|步骤|实验|流程|操作|滴定|显微镜|制备|sop/.test(p)) {
    return 'sop_sim'
  }
  if (/平衡|调控|勒夏特列|合成氨|欧姆|电压|电阻|酶|生态|种群|温度|压强|供需/.test(p)) {
    return 'param_balance'
  }
  if (/陷阱|错误|排雷|鉴证|伪史|bug|找错|辨伪|病句/.test(p)) {
    return 'forensics_scan'
  }
  if (/复杂度|排序|对比|大小|先后|年代|比较|o\(/i.test(p)) {
    return 'order_duel'
  }
  if (worldId === 'cybermatrix') return 'terminal_lab'
  return 'order_duel'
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

export function truncateCleanly(text: string, maxLen: number): string {
  const normalized = text.trim().replace(/\s+/g, ' ')
  if (!normalized || maxLen <= 0) return ''
  const allChars = Array.from(normalized)
  const wasTruncated = allChars.length > maxLen
  let chars = allChars.slice(0, maxLen)
  let trimmedUnclosedBracket = false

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
      if (first.idx === 0 || (first.open !== '(' && first.open !== '（')) {
        chars = chars.filter((_, idx) => idx !== first.idx)
        continue
      }
      chars = chars.slice(first.idx + 1)
      trimmedUnclosedBracket = true
      continue
    }
    break
  }

  let out = chars.join('')

  const quoteCount = (out.match(/"/g) || []).length
  if (quoteCount % 2 === 1) {
    const lastQ = out.lastIndexOf('"')
    const prefix = out.slice(0, lastQ)
    const prefixWordCount = (prefix.match(/[a-zA-Z0-9\u4e00-\u9fa5]/g) || []).length
    out = prefixWordCount >= 2 ? prefix : out.replace(/"/g, '')
  }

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

export function deriveShortGameTopic(cleanPrompt: string, maxLen = 18, subject?: string): string {
  let s = cleanPrompt
    .trim()
    .replace(
      /^(?:(?:请)?(?:帮我)?(?:做一款|做一个|制作一款|制作一个|生成一款|生成一个)|教我|我想学|练习|把课件|关于)+\s*/u,
      '',
    )
    .replace(/^[，。！？、；：,.;:!?\s]+/u, '')
    .trim()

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

  // Strip redundant leading subject prefix (e.g. "Python 中 print()..." -> "print()...") so title never reads "Python · Python 中 ..."
  if (subject && subject.trim()) {
    const esc = subject.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const stripped = s.replace(new RegExp(`^${esc}\\s*(?:中|的|里|之)?\\s*`, 'iu'), '').trim()
    if (Array.from(stripped).length >= 4) {
      s = stripped
    }
  }

  return truncateCleanly(s, maxLen)
}

// ===== Curated Authentic Campus Subject Packs (Zero Generic Filler!) =====

const PYTHON_PRINT_TERMINAL_TASKS: DslTerminalTask[] = [
  {
    missionTitle: '任务 1/4 · 用 sep 参数自定义多参数分隔符',
    codeTemplate: 'print("2026", "12", "20", ____)',
    expectedOutput: '2026-12-20',
    options: [
      {
        code: 'sep="-"',
        actualOutput: '2026-12-20',
        isCorrect: true,
        explanation: 'print() 默认参数 sep=" "（空格），指定 sep="-" 会把多个输出项用连字符拼接。',
      },
      {
        code: 'end="-"',
        actualOutput: '2026 12 20-',
        isCorrect: false,
        explanation: 'end 只控制整行末尾的结束符（默认换行 \\n），参数之间仍是空格！',
      },
      {
        code: 'join="-"',
        actualOutput: 'TypeError: "join" is an invalid keyword argument',
        isCorrect: false,
        explanation: 'print() 没有 join 参数，连接字符串用 "-".join(...)，而 print 分隔用 sep="-"。',
      },
    ],
  },
  {
    missionTitle: '任务 2/4 · 用 end 参数取消默认换行，让两句连在同一行',
    codeTemplate: 'print("进度:", ____); print("100%")',
    expectedOutput: '进度: 100%',
    options: [
      {
        code: 'end=" "',
        actualOutput: '进度: 100%',
        isCorrect: true,
        explanation: 'print() 默认 end="\\n"（自动换行），改为 end=" " 后下一次打印会紧接在同一行空格后！',
      },
      {
        code: 'sep=" "',
        actualOutput: '进度:\\n100%',
        isCorrect: false,
        explanation: '只有一个参数时 sep 不起作用，第一条 print 依然会在末尾自动换行！',
      },
      {
        code: 'end="\\n"',
        actualOutput: '进度:\\n100%',
        isCorrect: false,
        explanation: 'end="\\n" 正是 print 的默认换行行为，两次 print 会分成上下两行。',
      },
    ],
  },
  {
    missionTitle: '任务 3/4 · 用 f-string 精准保留两位小数',
    codeTemplate: 'pi = 3.14159; print(____)',
    expectedOutput: '圆周率≈3.14',
    options: [
      {
        code: 'f"圆周率≈{pi:.2f}"',
        actualOutput: '圆周率≈3.14',
        isCorrect: true,
        explanation: '字符串前加 f 启用 f-string，{变量:.2f} 表示按两位浮点数四舍五入格式化输出！',
      },
      {
        code: '"圆周率≈{pi:.2f}"',
        actualOutput: '圆周率≈{pi:.2f}',
        isCorrect: false,
        explanation: '漏掉前缀 f 后，花括号不会被解析，会原样把字符 {pi:.2f} 打印出来！',
      },
      {
        code: 'f"圆周率≈{pi:2d}"',
        actualOutput: 'ValueError: Unknown format code "d" for float',
        isCorrect: false,
        explanation: 'd 仅用于整数格式化，浮点数保留小数位必须用 .2f！',
      },
    ],
  },
  {
    missionTitle: '任务 4/4 · 识别转义字符与原始字符串 r"..."',
    codeTemplate: 'print(____)',
    expectedOutput: 'C:\\new\\test.py',
    options: [
      {
        code: 'r"C:\\new\\test.py"',
        actualOutput: 'C:\\new\\test.py',
        isCorrect: true,
        explanation: '原始字符串 r"..." 会关闭反斜杠转义，让 Windows 路径里的 \\n 和 \\t 原样安全输出！',
      },
      {
        code: '"C:\\new\\test.py"',
        actualOutput: 'C:\\n ew   est.py（\\n换行、\\t变制表符!）',
        isCorrect: false,
        explanation: '普通字符串中 \\n 会被当成换行、\\t 会被当成制表符 Tab，路径会被撕碎！',
      },
      {
        code: 'f"C:\\new\\test.py"',
        actualOutput: 'C:\\n ew   est.py（f-string 仍会转义!）',
        isCorrect: false,
        explanation: '单纯 f-string 仍然执行反斜杠转义，需要 raw string（r"..." 或 rf"..."）才禁止转义。',
      },
    ],
  },
]

const PYTHON_BASICS_TERMINAL_TASKS: DslTerminalTask[] = [
  {
    missionTitle: '任务 1/4 · 列表切片反转字符串',
    codeTemplate: 's = "AXIOM"; print(____)',
    expectedOutput: 'MOIXA',
    options: [
      {
        code: 's[::-1]',
        actualOutput: 'MOIXA',
        isCorrect: true,
        explanation: '切片 [start:stop:step] 步长设为 -1 时从尾到头完整反转序列。',
      },
      {
        code: 's[-1:0]',
        actualOutput: '""（空字符串）',
        isCorrect: false,
        explanation: '默认步长为 +1，从末尾索引 -1 向左无法到达 0，返回空串！',
      },
      {
        code: 's[0:-1]',
        actualOutput: 'AXIO',
        isCorrect: false,
        explanation: '切片左闭右开，s[0:-1] 会截掉最后一个字符而不是反转。',
      },
    ],
  },
  {
    missionTitle: '任务 2/4 · range() 左闭右开边界',
    codeTemplate: 'print(list(____))',
    expectedOutput: '[1, 2, 3, 4]',
    options: [
      {
        code: 'range(1, 5)',
        actualOutput: '[1, 2, 3, 4]',
        isCorrect: true,
        explanation: 'range(start, stop) 严格左闭右开，包含 1 但不包含 5，正好产出 1~4。',
      },
      {
        code: 'range(1, 4)',
        actualOutput: '[1, 2, 3]',
        isCorrect: false,
        explanation: 'stop=4 不被包含，会少掉 4！',
      },
      {
        code: 'range(4)',
        actualOutput: '[0, 1, 2, 3]',
        isCorrect: false,
        explanation: '单参数 range(4) 默认从 0 开始，不是从 1 开始。',
      },
    ],
  },
  {
    missionTitle: '任务 3/4 · 字典安全取值防 KeyError',
    codeTemplate: 'd = {"math": 95}; print(____)',
    expectedOutput: '0',
    options: [
      {
        code: 'd.get("chem", 0)',
        actualOutput: '0',
        isCorrect: true,
        explanation: 'dict.get(key, default) 在键不存在时安全返回默认值 0，绝不崩程序。',
      },
      {
        code: 'd["chem"]',
        actualOutput: 'KeyError: "chem"',
        isCorrect: false,
        explanation: '方括号访问不存在的键会直接抛出 KeyError 异常中断运行！',
      },
      {
        code: 'd.pop("chem")',
        actualOutput: 'KeyError: "chem"',
        isCorrect: false,
        explanation: '不传默认值的 pop() 遇到缺失键同样会报 KeyError。',
      },
    ],
  },
  {
    missionTitle: '任务 4/4 · 区分 None 与真零值 0',
    codeTemplate: 'val = 0; print("有效" if ____ else "空缺")',
    expectedOutput: '有效',
    options: [
      {
        code: 'val is not None',
        actualOutput: '有效',
        isCorrect: true,
        explanation: 'is not None 只排除 None，真实数值 0 会被准确识别为有效读数！',
      },
      {
        code: 'bool(val)',
        actualOutput: '空缺',
        isCorrect: false,
        explanation: 'Python 中 0 的布尔值为 False，直接做真值判断会误杀真零值！',
      },
      {
        code: 'val != 0',
        actualOutput: '空缺',
        isCorrect: false,
        explanation: '这会把真零值 0 当成空缺过滤掉。',
      },
    ],
  },
]

const MATH_TERMINAL_TASKS: DslTerminalTask[] = [
  {
    missionTitle: '任务 1/3 · 复合函数链式法则求导',
    codeTemplate: 'd/dx [ sin(x²) ] = ____',
    expectedOutput: '2x · cos(x²)',
    options: [
      {
        code: '2x · cos(x²)',
        actualOutput: '2x · cos(x²)  [外导 × 内导 = cos(x²) × 2x]',
        isCorrect: true,
        explanation: '链式法则：先对外层 sin(u) 求导得 cos(u)，再乘内层 u=x² 的导数 2x。',
      },
      {
        code: 'cos(x²)',
        actualOutput: 'cos(x²)  [漏乘内层导数 2x!]',
        isCorrect: false,
        explanation: '高频扣分点！复合函数求导必须剥洋葱乘上内层导数 2x。',
      },
      {
        code: 'cos(2x)',
        actualOutput: 'cos(2x)  [错误替换内层变量!]',
        isCorrect: false,
        explanation: '外层求导时内层 x² 必须保持原样不动，再整体乘 2x。',
      },
    ],
  },
  {
    missionTitle: '任务 2/3 · 对称区间奇偶定积分秒杀',
    codeTemplate: '∫_{-2}^{2} (x³ + 3) dx = ____',
    expectedOutput: '12',
    options: [
      {
        code: '12',
        actualOutput: '∫x³dx = 0（奇函数） + 3×(2-(-2)) = 12',
        isCorrect: true,
        explanation: '对称区间 [-2, 2] 上奇函数 x³ 积分为 0，常函数 3 积分为 3×4 = 12。',
      },
      {
        code: '0',
        actualOutput: '0  [忽略了常数项 3 是偶函数!]',
        isCorrect: false,
        explanation: '只有奇函数项 x³ 抵消为 0，偶函数常数项 3 不能丢！',
      },
      {
        code: '6',
        actualOutput: '6  [漏乘 2 倍对称区间!]',
        isCorrect: false,
        explanation: '区间长度是 2 - (-2) = 4，3×4 = 12 而非 3×2。',
      },
    ],
  },
  {
    missionTitle: '任务 3/3 · 重要极限 (sin x - x) / x³ (x→0)',
    codeTemplate: 'lim_{x→0} (sin x - x) / x³ = ____',
    expectedOutput: '-1/6',
    options: [
      {
        code: '-1/6',
        actualOutput: '泰勒展开 sin x = x - x³/6 + o(x³) → -1/6',
        isCorrect: true,
        explanation: '加减法出现低阶相消时不可直接用 sin x ~ x，展开到 x³ 项立得 -1/6。',
      },
      {
        code: '0',
        actualOutput: '0  [加减法误用等价无穷小 sin x ~ x!]',
        isCorrect: false,
        explanation: '加减相消时直接等价替换会丢失三次主项导致错解为 0！',
      },
      {
        code: '1/6',
        actualOutput: '1/6  [泰勒展开正负号写反!]',
        isCorrect: false,
        explanation: 'sin x = x - x³/3! + ...，三次项系数为负号 -1/6。',
      },
    ],
  },
]

const PYTHON_PRINT_DUEL_ROUNDS: DslDuelRound[] = [
  {
    prompt: '想让 print("A", "B") 输出 A-B（而非 A B），应使用哪个参数？',
    leftLabel: 'sep="-"',
    rightLabel: 'end="-"',
    winner: 'left',
    ruleReason: 'sep 控制多个参数之间的分隔符（默认空格），end 仅控制整行末尾的结束符。',
  },
  {
    prompt: '想让连续两次 print() 打印在同一行不换行，应设置哪个参数？',
    leftLabel: 'sep=""',
    rightLabel: 'end=""',
    winner: 'right',
    ruleReason: 'print() 默认 end="\\n" 自动换行，把 end 改为空串或空格即可同行续打。',
  },
  {
    prompt: 'x = 3.14159，哪一句能把变量精准保留 2 位小数输出为 3.14？',
    leftLabel: 'print(f"{x:.2f}")',
    rightLabel: 'print("{x:.2f}")',
    winner: 'left',
    ruleReason: '必须加前缀 f 启用 f-string，否则 {x:.2f} 只会被当普通字符原样打印。',
  },
  {
    prompt: '打印 Windows 路径 C:\\new\\a.txt 时，哪一种写法不会把 \\n 误当成换行？',
    leftLabel: 'print("C:\\new\\a.txt")',
    rightLabel: 'print(r"C:\\new\\a.txt")',
    winner: 'right',
    ruleReason: '原始字符串 r"..." 禁用反斜杠转义，保护路径中的 \\n 与 \\t 原样显示。',
  },
]

const PYTHON_PRINT_FORENSICS_CLUES: DslForensicsClue[] = [
  {
    id: 'p1',
    label: 'print("分数:" + 98)',
    x: 0.28,
    y: 0.34,
    isFault: true,
    inspectHint: '核查 + 号两侧数据类型是否一致',
    verdictReason: '✕ TypeError！Python 不允许 str 与 int 直接用 + 拼接，应改用逗号 print("分数:", 98) 或 f-string！',
  },
  {
    id: 'p2',
    label: 'print("a", "b", end="-")  # 期望 a-b',
    x: 0.72,
    y: 0.34,
    isFault: true,
    inspectHint: '核查 end 与 sep 各自控制的位置',
    verdictReason: '✕ 参数错用！这句会打印 "a b-" 而非 "a-b"，改变多参数间距必须用 sep="-"！',
  },
  {
    id: 'p3',
    label: 'print(f"π={3.14159:.2f}")  # 输出 π=3.14',
    x: 0.28,
    y: 0.68,
    isFault: false,
    inspectHint: '核查 f-string 前缀与 .2f 格式符',
    verdictReason: '✓ 正确无误！f-string 的 :.2f 会按四舍五入精确输出两位小数。',
  },
  {
    id: 'p4',
    label: 'print("Hi", end=" ")  # 取消末尾换行',
    x: 0.72,
    y: 0.68,
    isFault: false,
    inspectHint: '核查 print 默认 end="\\n" 的覆盖方式',
    verdictReason: '✓ 正确无误！将 end 设为空格可取消默认换行，让后续 print 同行衔接。',
  },
]

/**
 * Engine A — Curated Built-in Authentic Compiler (ZERO Generic Boilerplate!).
 * Returns `isOfflineUnmatched: true` if prompt does NOT match any authentic local pack,
 * so UI can honestly guide the learner to AI generation or custom rule entry!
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

  const shortTopic = deriveShortGameTopic(cleanPrompt, 18, subject)
  const title = `《${subject} · ${shortTopic || '知识熔炉'}》`
  const lower = cleanPrompt.toLowerCase()

  const isPrintTopic = /print|打印|输出|f-string|格式化|sep|end|转义/.test(lower)
  const isAlgoTopic = /复杂度|算法|排序|二分|哈希|o\(/i.test(lower)
  const isPyBasics = /python|切片|列表|字典|循环|range|none|语法|变量|函数/.test(lower)
  const isCalcTopic = /微积分|导数|求导|积分|极限|链式|极值|拐点|泰勒|洛必达/.test(lower)
  const isChemEqTopic = /合成氨|化学平衡|勒夏特列|温度|压强|滴定|酸碱|ph/.test(lower)
  const isBioPcrTopic = /pcr|扩增|基因|变性|退火|延伸/.test(lower)
  const isBioBalanceTopic = /酶|生态|种群|光合|湿地/.test(lower)
  const isPhysicsTopic = /物理|电路|欧姆|电压|电阻|抛体|力学|能量/.test(lower)
  const isHistoryTopic = /历史|朝代|年代|史料|印刷|蒸汽机|革命|北宋/.test(lower)
  const isEnglishTopic = /英语|词根|从句|语法|时态|定语/.test(lower)

  let dslSpec: GameDslSpec | null = null
  let matchedBuiltin = true

  if (input.templateId === 'terminal_lab') {
    if (isPrintTopic) {
      dslSpec = {
        objective: '在仿真实 Python 终端中补全 print() 参数与格式化表达式，点击运行比对真实输出！',
        ruleBanner: 'Python print() 实时终端 · 看清 sep / end / f-string / r"..." 真实差异',
        speedFactor,
        terminalTasks: PYTHON_PRINT_TERMINAL_TASKS,
      }
    } else if (isPyBasics || isAlgoTopic) {
      dslSpec = {
        objective: '补全 Python 核心语法表达式并运行，在终端里实时验证切片、range 与字典行为！',
        ruleBanner: 'Python 终端实操台 · 运行结果与报错真实可见',
        speedFactor,
        terminalTasks: PYTHON_BASICS_TERMINAL_TASKS,
      }
    } else if (isCalcTopic) {
      dslSpec = {
        objective: '在公式验证终端里选择精确微积分表达式，对比符号推导结果击破高频陷阱！',
        ruleBanner: '微积分公式终端 · 链式法则 / 奇偶积分 / 泰勒极限',
        speedFactor,
        terminalTasks: MATH_TERMINAL_TASKS,
      }
    } else {
      matchedBuiltin = false
    }
  } else if (input.templateId === 'order_duel') {
    if (isPrintTopic) {
      dslSpec = {
        objective: '限时判断 Python print() 的正确参数与格式化写法，在卡牌触底前精准拦截！',
        ruleBanner: 'Python print() 判定对决 · 连续答对触发连击护盾',
        speedFactor,
        duelRounds: PYTHON_PRINT_DUEL_ROUNDS,
      }
    } else if (isAlgoTopic) {
      dslSpec = {
        objective: `根据「${truncateCleanly(cleanPrompt, 34) || shortTopic}」的知识判定规则，在倒计时内选出正确一方击碎误差护盾！`,
        ruleBanner: `${subject}知识即规则 · 连续答对触发连击加速`,
        speedFactor,
        duelRounds: [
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
        ],
      }
    } else if (isCalcTopic || (worldId === 'axiom' && !input.topicPrompt.trim())) {
      dslSpec = {
        objective: '在护盾倒计时内判定更高阶增长函数、分部积分选 u 与复合求导正误！',
        ruleBanner: '微积分核心法则对决 · 连续答对触发连击加速',
        speedFactor,
        duelRounds: [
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
            prompt: "复合函数求导 [sin(x²)]' 哪一个才是完整导数？",
            leftLabel: 'cos(x²)',
            rightLabel: '2x·cos(x²)',
            winner: 'right',
            ruleReason: '链式法则必须外导乘内导，内层 x² 的导数 2x 绝不可遗漏',
          },
        ],
      }
    } else if (isHistoryTopic) {
      dslSpec = {
        objective: '按历史发生先后顺序在卡牌触底前精准判定更早的文明节点！',
        ruleBanner: '历史时序对决 · 连续答对触发连击加速',
        speedFactor,
        duelRounds: [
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
        ],
      }
    } else if (isEnglishTopic) {
      dslSpec = {
        objective: '快速辨别地道学术英语词根含义与定语/状语从句正确用法！',
        ruleBanner: '英语语法与词根对决 · 精准识别句法主干',
        speedFactor,
        duelRounds: [
          {
            prompt: '词根 "dict"（说）+ 前缀 "contra-"（相反）构成的词意是？',
            leftLabel: 'contradiction (矛盾/反驳)',
            rightLabel: 'prediction (预测)',
            winner: 'left',
            ruleReason: 'contra- 表示“反对/相反”，pre- 表示“提前/预先”。',
          },
          {
            prompt: '修饰先行词 the bridge 且在从句中作宾语，应选哪一项？',
            leftLabel: 'The bridge that we built',
            rightLabel: 'The bridge where we built',
            winner: 'left',
            ruleReason: 'built 缺宾语，须用关系代词 that/which，不可用关系副词 where。',
          },
          {
            prompt: '表示“尽管雨下得很大”，哪一句语法完全正确？',
            leftLabel: 'Although it rained, we went.',
            rightLabel: 'Although it rained, but we went.',
            winner: 'left',
            ruleReason: '英语中 although/though 不可与 but 同时连用！',
          },
        ],
      }
    } else {
      matchedBuiltin = false
    }
  } else if (input.templateId === 'param_balance') {
    if (isChemEqTopic) {
      dslSpec = {
        objective: `调节温度与压强滑块，令「${shortTopic}」反应体系收敛于目标经济稳态绿带！`,
        ruleBanner: '合成氨勒夏特列平衡调控 · 兼顾反应速率与产率',
        speedFactor,
        balanceSpec: {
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
        },
      }
    } else if (isBioBalanceTopic) {
      dslSpec = {
        objective: '调节温度与 pH/底物滑块，使酶促反应 / 湿地生态系统进入高效稳态带！',
        ruleBanner: '生物稳态参数调控 · 偏离最适区触发失活预警',
        speedFactor,
        balanceSpec: {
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
        },
      }
    } else if (isPhysicsTopic) {
      dslSpec = {
        objective: '调节电源电压 U 与滑动变阻器阻值 R，使工作电流 I = U/R 稳稳落入额定安全带！',
        ruleBanner: '欧姆定律电路调控 · 过流烧毁 / 欠流不亮实时预警',
        speedFactor,
        balanceSpec: {
          paramALabel: '电源电压 U',
          paramBLabel: '串联电阻 R',
          targetZoneLabel: '额定安全工作电流带 (I = U / R)',
          targetA: [46, 66],
          targetB: [50, 72],
          formulaText: 'I = U / R  ·  P = U² / R（防过流烧毁与欠压熄灭）',
          successReason: '电压与电阻精准匹配，支路电流稳定在额定安全区内！',
          lowAHint: '电压过低导致电路电流不足，用电器无法达到额定功率！',
          highAHint: '电压过高引起电流急剧攀升，触发过载熔断警报！',
          badBHint: '电阻值与当前电压不匹配，调节滑动变阻器 R 使电流回到安全绿带。',
        },
      }
    } else {
      matchedBuiltin = false
    }
  } else if (input.templateId === 'forensics_scan') {
    if (isPrintTopic) {
      dslSpec = {
        objective: '移动扫描镜检视 4 段 Python print 代码片段，点击揪出 2 处语法或逻辑 Bug！',
        ruleBanner: 'Python print() 代码排雷镜 · 亲自用运行规则判错',
        speedFactor,
        forensicsClues: PYTHON_PRINT_FORENSICS_CLUES,
      }
    } else if (isCalcTopic || (worldId === 'axiom' && !input.topicPrompt.trim())) {
      dslSpec = {
        objective: '移动扫描镜查验 4 份微积分演算草稿，点击揪出 2 处高频伪推导陷阱！',
        ruleBanner: '扫描镜仅给中性线索不剧透 · 亲自用微积分定理判伪',
        speedFactor,
        forensicsClues: [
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
            inspectHint: "检档线索：复合函数外层已求导，核查是否遗漏内层 g'(x)",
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
        ],
      }
    } else {
      matchedBuiltin = false
    }
  } else if (input.templateId === 'sop_sim') {
    if (isBioPcrTopic) {
      dslSpec = {
        objective: '严格遵循 PCR 热循环规范顺序依次执行 4 项关键操作，零失误通关！',
        ruleBanner: '错序操作将即时触发真实分子生物学实验失败推演',
        speedFactor,
        sopSteps: [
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
            hazardWarning: "引物尚未结合就启动延伸，Taq 酶无法找到 3'-OH 起始端！",
            doneNote: "✓ Taq DNA 聚合酶沿 5'→3' 方向完成指数扩增",
          },
          {
            id: 's4',
            label: '琼脂糖凝胶电泳鉴定产物条带',
            safeOrder: 3,
            hazardWarning: '扩增循环尚未完成，电泳泳道将为空白无条带！',
            doneNote: '✓ 紫外成像出现清晰目标长度荧光条带',
          },
        ],
      }
    } else if (isChemEqTopic) {
      dslSpec = {
        objective: '按酸碱中和滴定国家实验规范依次执行 4 项核心操作，杜绝浓度偏差！',
        ruleBanner: '滴定规范实操 · 漏润洗或错润洗将触发真实误差警报',
        speedFactor,
        sopSteps: [
          {
            id: 'c1',
            label: '滴定管查漏并用蒸馏水洗净',
            safeOrder: 0,
            hazardWarning: '未先查漏水洗就装液，活塞渗漏将导致读数全盘失真！',
            doneNote: '✓ 滴定管密闭良好、内壁洁净不挂水珠',
          },
          {
            id: 'c2',
            label: '用标准液润洗滴定管 2~3 次（锥形瓶严禁润洗）',
            safeOrder: 1,
            hazardWarning: '未水洗直接润洗会浪费试剂，且跳过润洗会稀释标准液令测得浓度偏高！',
            doneNote: '✓ 管壁浓度与标准液一致，锥形瓶无额外溶质引入',
          },
          {
            id: 'c3',
            label: '赶走尖嘴气泡并平视凹液面记录初读数 V₁',
            safeOrder: 2,
            hazardWarning: '请先润洗装液后再排气读数，否则气泡消失会虚增消耗体积！',
            doneNote: '✓ 尖嘴充满液柱，V₁ 平视读数精确至 0.01 mL',
          },
          {
            id: 'c4',
            label: '边摇锥形瓶边滴定至微粉 30s 不褪并读 V₂',
            safeOrder: 3,
            hazardWarning: '前序准备未完成就开滴，将引入不可逆系统误差！',
            doneNote: '✓ 完美捕捉滴定终点，可代入 c₁V₁=c₂V₂ 反算未知浓度',
          },
        ],
      }
    } else {
      matchedBuiltin = false
    }
  }

  // Honest Offline Guardrail: NEVER emit unrelated "控制变量/单一特例" filler!
  if (!matchedBuiltin || !dslSpec) {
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
      dslSource: 'offline_unmatched',
      isOfflineUnmatched: true,
      dslSpec: {
        objective: `离线本地库暂未内置「${shortTopic || cleanPrompt}」的专属知识规则（绝不套用无关话术）。请连接 AI 引擎 3 秒现编，或手动录入 1~3 条考点立刻生成！`,
        ruleBanner: '诚实留白 · 待接入 AI 现编或由你录入专属考点',
        speedFactor,
        terminalTasks: [],
        duelRounds: [],
      },
      iterationHistory: [`等待 AI 现编 / 自定义考点：${cleanPrompt}`],
      playCount: 0,
      createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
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
    dslSource: 'builtin_pack',
    isOfflineUnmatched: false,
    dslSpec,
    iterationHistory: [`初版生成：${cleanPrompt}`],
    playCount: 0,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
}

// ===== Strict JSON Validator for AI-Compiled Game DSL Specs =====

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced ? fenced[1] : raw).trim()
  const first = candidate.indexOf('{')
  const last = candidate.lastIndexOf('}')
  if (first === -1 || last <= first) return null
  try {
    const parsed = JSON.parse(candidate.slice(first, last + 1)) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function validateAiDslSpec(
  raw: unknown,
  templateId: GameMechanicId,
  speedFactor: number,
): GameDslSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const objective = typeof o.objective === 'string' && o.objective.trim() ? o.objective.trim().slice(0, 120) : ''
  const ruleBanner = typeof o.ruleBanner === 'string' && o.ruleBanner.trim() ? o.ruleBanner.trim().slice(0, 60) : 'AI 定制知识规则引擎'
  if (!objective) return null

  if (templateId === 'terminal_lab' && Array.isArray(o.terminalTasks)) {
    const tasks: DslTerminalTask[] = o.terminalTasks
      .map((item) => {
        if (!item || typeof item !== 'object') return null
        const t = item as Record<string, unknown>
        const options = Array.isArray(t.options)
          ? t.options
              .map((opt) => {
                if (!opt || typeof opt !== 'object') return null
                const x = opt as Record<string, unknown>
                if (typeof x.code !== 'string' || !x.code.trim() || typeof x.actualOutput !== 'string' || typeof x.isCorrect !== 'boolean') return null
                return {
                  code: x.code.trim().slice(0, 48),
                  actualOutput: x.actualOutput.slice(0, 64),
                  isCorrect: x.isCorrect,
                  explanation: typeof x.explanation === 'string' ? x.explanation.trim().slice(0, 110) : '观察终端运行输出差异！',
                }
              })
              .filter((x): x is DslTerminalOption => x !== null)
          : []
        if (
          typeof t.missionTitle !== 'string' ||
          typeof t.codeTemplate !== 'string' || !t.codeTemplate.trim().slice(0, 80).includes('____') ||
          typeof t.expectedOutput !== 'string' ||
          options.length < 2 ||
          options.length > 3 ||
          options.filter(x => x.isCorrect).length !== 1 ||
          new Set(options.map(x => x.code)).size !== options.length
        ) {
          return null
        }
        return {
          missionTitle: t.missionTitle.trim().slice(0, 48),
          codeTemplate: t.codeTemplate.trim().slice(0, 80),
          expectedOutput: t.expectedOutput.slice(0, 64),
          options: options.slice(0, 3),
        }
      })
      .filter((x): x is DslTerminalTask => x !== null)
    if (tasks.length >= 2) {
      return { objective, ruleBanner, speedFactor, terminalTasks: tasks.slice(0, 5) }
    }
  }

  if (templateId === 'order_duel' && Array.isArray(o.duelRounds)) {
    const rounds: DslDuelRound[] = o.duelRounds
      .map((item) => {
        if (!item || typeof item !== 'object') return null
        const r = item as Record<string, unknown>
        if (
          typeof r.prompt !== 'string' ||
          typeof r.leftLabel !== 'string' ||
          typeof r.rightLabel !== 'string' ||
          (r.winner !== 'left' && r.winner !== 'right')
        ) {
          return null
        }
        return {
          prompt: r.prompt.trim().slice(0, 72),
          leftLabel: r.leftLabel.trim().slice(0, 26),
          rightLabel: r.rightLabel.trim().slice(0, 26),
          winner: r.winner,
          ruleReason: typeof r.ruleReason === 'string' ? r.ruleReason.trim().slice(0, 100) : '按学科核心规律判定。',
        }
      })
      .filter((x): x is DslDuelRound => x !== null)
    if (rounds.length >= 2) {
      return { objective, ruleBanner, speedFactor, duelRounds: rounds.slice(0, 6) }
    }
  }

  if (templateId === 'param_balance' && o.balanceSpec && typeof o.balanceSpec === 'object') {
    const b = o.balanceSpec as Record<string, unknown>
    const tA = Array.isArray(b.targetA) && b.targetA.length === 2 ? [Number(b.targetA[0]), Number(b.targetA[1])] : null
    const tB = Array.isArray(b.targetB) && b.targetB.length === 2 ? [Number(b.targetB[0]), Number(b.targetB[1])] : null
    if (
      typeof b.paramALabel === 'string' &&
      typeof b.paramBLabel === 'string' &&
      tA &&
      tB &&
      Number.isFinite(tA[0]) &&
      Number.isFinite(tA[1]) &&
      Number.isFinite(tB[0]) &&
      Number.isFinite(tB[1])
    ) {
      const a0 = Math.max(15, Math.min(75, Math.round(Math.min(tA[0], tA[1]))))
      const a1 = Math.max(a0 + 12, Math.min(90, Math.round(Math.max(tA[0], tA[1]))))
      const b0 = Math.max(15, Math.min(75, Math.round(Math.min(tB[0], tB[1]))))
      const b1 = Math.max(b0 + 12, Math.min(90, Math.round(Math.max(tB[0], tB[1]))))
      return {
        objective,
        ruleBanner,
        speedFactor,
        balanceSpec: {
          paramALabel: b.paramALabel.trim().slice(0, 22),
          paramBLabel: b.paramBLabel.trim().slice(0, 22),
          targetZoneLabel: typeof b.targetZoneLabel === 'string' ? b.targetZoneLabel.trim().slice(0, 36) : '目标动态稳态区',
          targetA: [a0, a1],
          targetB: [b0, b1],
          formulaText: typeof b.formulaText === 'string' ? b.formulaText.trim().slice(0, 60) : 'f(X, Y) → Equilibrium',
          successReason: typeof b.successReason === 'string' ? b.successReason.trim().slice(0, 100) : '双变量参数耦合进入稳态绿带！',
          lowAHint: typeof b.lowAHint === 'string' ? b.lowAHint.trim().slice(0, 90) : '参数 A 偏低，请适度调高。',
          highAHint: typeof b.highAHint === 'string' ? b.highAHint.trim().slice(0, 90) : '参数 A 过高，请适度下调。',
          badBHint: typeof b.badBHint === 'string' ? b.badBHint.trim().slice(0, 90) : '参数 B 尚未匹配，请微调。',
        },
      }
    }
  }

  if (templateId === 'forensics_scan' && Array.isArray(o.forensicsClues)) {
    const coords = [
      { x: 0.28, y: 0.34 },
      { x: 0.72, y: 0.34 },
      { x: 0.28, y: 0.68 },
      { x: 0.72, y: 0.68 },
    ]
    const clues: DslForensicsClue[] = o.forensicsClues
      .slice(0, 4)
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null
        const c = item as Record<string, unknown>
        if (typeof c.label !== 'string') return null
        return {
          id: `ai-f${idx + 1}`,
          label: c.label.trim().slice(0, 38),
          x: coords[idx].x,
          y: coords[idx].y,
          isFault: Boolean(c.isFault),
          inspectHint: typeof c.inspectHint === 'string' ? c.inspectHint.trim().slice(0, 44) : '核查核心条件与事实依据',
          verdictReason: typeof c.verdictReason === 'string' ? c.verdictReason.trim().slice(0, 100) : '请结合本学科原理复核。',
        }
      })
      .filter((x): x is DslForensicsClue => x !== null)
    if (clues.length === 4 && clues.some((c) => c.isFault) && clues.some((c) => !c.isFault)) {
      return { objective, ruleBanner, speedFactor, forensicsClues: clues }
    }
  }

  if (templateId === 'sop_sim' && Array.isArray(o.sopSteps)) {
    const steps: DslSopStep[] = o.sopSteps
      .slice(0, 5)
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null
        const s = item as Record<string, unknown>
        if (typeof s.label !== 'string') return null
        return {
          id: `ai-s${idx + 1}`,
          label: s.label.trim().slice(0, 36),
          safeOrder: idx,
          hazardWarning: typeof s.hazardWarning === 'string' ? s.hazardWarning.trim().slice(0, 90) : '步骤顺序错误，将导致实验偏差！',
          doneNote: typeof s.doneNote === 'string' ? s.doneNote.trim().slice(0, 80) : '✓ 当前规范步骤执行完成',
        }
      })
      .filter((x): x is DslSopStep => x !== null)
    if (steps.length >= 3) {
      return { objective, ruleBanner, speedFactor, sopSteps: steps }
    }
  }

  return null
}

function buildDslSchemaPrompt(templateId: GameMechanicId): string {
  if (templateId === 'terminal_lab') {
    return `仅输出严格 JSON（禁止多余说明或 Markdown 废话），结构：
{"title":"简短标题","objective":"一句玩法目标","ruleBanner":"顶部规则横幅","terminalTasks":[{"missionTitle":"任务1/4·具体考点","codeTemplate":"含 ____ 占位符的真实代码或公式","expectedOutput":"期望运行输出","options":[{"code":"选项1代码","actualOutput":"运行选项1后的真实输出","isCorrect":true,"explanation":"原理解释"},{"code":"干扰项代码","actualOutput":"运行干扰项后的真实错误输出","isCorrect":false,"explanation":"错因解释"},{"code":"干扰项2","actualOutput":"运行后的真实输出或报错","isCorrect":false,"explanation":"错因解释"}]}]}
要求：生成 4 个循序渐进的真实考点任务，选项的 actualOutput 必须是该代码/公式真实执行后的输出或真实报错！`
  }
  if (templateId === 'order_duel') {
    return `仅输出严格 JSON，结构：
{"title":"简短标题","objective":"一句玩法目标","ruleBanner":"顶部规则横幅","duelRounds":[{"prompt":"具体判定题干","leftLabel":"左选项(<=18字)","rightLabel":"右选项(<=18字)","winner":"left","ruleReason":"核心原理解析"}]}
要求：生成 4 轮紧扣用户主题的高含金量实战判定题（winner 只能是 "left" 或 "right"，严禁空泛套话）。`
  }
  if (templateId === 'param_balance') {
    return `仅输出严格 JSON，结构：
{"title":"简短标题","objective":"一句玩法目标","ruleBanner":"顶部规则横幅","balanceSpec":{"paramALabel":"真实物理/学科变量A","paramBLabel":"真实变量B","targetZoneLabel":"最佳稳态区说明","targetA":[46,66],"targetB":[50,70],"formulaText":"真实核心公式","successReason":"达标原理解释","lowAHint":"A偏低的真实学科后果","highAHint":"A过高的真实学科后果","badBHint":"B偏离的真实学科后果"}}`
  }
  if (templateId === 'forensics_scan') {
    return `仅输出严格 JSON，结构：
{"title":"简短标题","objective":"一句玩法目标","ruleBanner":"顶部规则横幅","forensicsClues":[{"label":"具体学科陈述或代码(<=26字)","isFault":true,"inspectHint":"中性核查角度(严禁直接写错误/正确剧透!)","verdictReason":"揭晓后的真实学科解析"}]}
要求：恰好 4 条线索（2 条 isFault:true，2 条 isFault:false），全部紧扣用户主题。`
  }
  return `仅输出严格 JSON，结构：
{"title":"简短标题","objective":"一句玩法目标","ruleBanner":"顶部规则横幅","sopSteps":[{"label":"真实规范操作步骤(不要写步骤一/二)","hazardWarning":"错序执行引发的真实后果","doneNote":"完成该步的真实效果"}]}
要求：恰好 4 个按正确先后顺序排列的真实操作步骤。`
}

/**
 * Primary Engine A Async Compiler:
 * 1) Backend Teammate B `POST /api/ai/generate-game` (`outputFormat: 'dsl_json'`)
 * 2) User BYO OpenAI-compatible API structured JSON (fast ~3s, 95%+ zero-crash reliability!)
 * 3) Curated authentic built-in subject packs (or honest `isOfflineUnmatched: true` — NEVER generic filler!)
 */
export async function compileGameWithAi(input: {
  topicPrompt: string
  subject?: string
  worldId?: string
  templateId: GameMechanicId
  artStyle: GameArtStyleId
  difficulty: GameDifficultyId
  seedKeywords?: string[]
}): Promise<ForgedGameItem> {
  const detected = detectSubjectFromPrompt(input.topicPrompt)
  const worldId = input.worldId || detected.worldId
  const subject = input.subject || detected.subject
  const cleanPrompt = input.topicPrompt.trim() || `${subject}核心考点实战演练`
  const speedFactor = input.difficulty === 'beginner' ? 0.8 : input.difficulty === 'master' ? 1.35 : 1.0
  const shortTopic = deriveShortGameTopic(cleanPrompt, 18, subject)
  const defaultTitle = `《${subject} · ${shortTopic || '知识熔炉'}》`

  // Tier 1: Backend Teammate B JSON DSL Endpoint
  try {
    const res = await api.generateGameWithAi({
      topicPrompt: cleanPrompt,
      subject,
      templateId: input.templateId,
      artStyle: input.artStyle,
      difficulty: input.difficulty,
      outputFormat: 'dsl_json',
    })
    const validated = validateAiDslSpec(res?.dslSpec, input.templateId, speedFactor)
    if (validated) {
      return {
        id: `fg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: res?.title ? `《${truncateCleanly(res.title.replace(/[《》]/g, ''), 20)}》` : defaultTitle,
        worldId,
        subject,
        topicPrompt: cleanPrompt,
        templateId: input.templateId,
        artStyle: input.artStyle,
        difficulty: input.difficulty,
        engineMode: 'canvas_dsl',
        dslSource: 'backend_ai',
        isOfflineUnmatched: false,
        dslSpec: validated,
        iterationHistory: [`后端 AI 定制：${cleanPrompt}`],
        playCount: 0,
        createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      }
    }
  } catch {
    // Graceful fallthrough to Tier 2 / Tier 3
  }

  // Tier 2: Optional BYO OpenAI-Compatible API -> Compact Structured JSON DSL (~800 tokens!)
  if (isByoAiReady()) {
    const raw = await callByoChatCompletion(
      [
        {
          role: 'system',
          content: `你是严谨的学科教育游戏设计师（灵感源自港大 Game-Anything：把真实知识点融进游戏判定规则，绝不输出与主题无关的空泛套话）。\n${buildDslSchemaPrompt(input.templateId)}`,
        },
        {
          role: 'user',
          content: `学科：${subject}\n学习主题：${cleanPrompt}\n难度：${input.difficulty}\n${input.seedKeywords?.length ? `补充关键词：${input.seedKeywords.join('、')}\n` : ''}请严格按上述 JSON 结构直接输出，所有内容必须 100% 紧扣「${cleanPrompt}」的真实知识！`,
        },
      ],
      { temperature: 0.45, maxTokens: 1600, timeoutMs: 25000 },
    )
    if (raw) {
      const obj = extractJsonObject(raw)
      const validated = validateAiDslSpec(obj, input.templateId, speedFactor)
      if (validated) {
        const aiTitle = typeof obj?.title === 'string' && obj.title.trim()
          ? `《${truncateCleanly(obj.title.replace(/[《》]/g, ''), 20)}》`
          : defaultTitle
        return {
          id: `fg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          title: aiTitle,
          worldId,
          subject,
          topicPrompt: cleanPrompt,
          templateId: input.templateId,
          artStyle: input.artStyle,
          difficulty: input.difficulty,
          engineMode: 'canvas_dsl',
          dslSource: 'byo_ai',
          isOfflineUnmatched: false,
          dslSpec: validated,
          iterationHistory: [`BYO AI 定制：${cleanPrompt}`],
          playCount: 0,
          createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
        }
      }
    }
  }

  // Tier 3: Authentic Local Knowledge Pack or Honest Offline Unmatched State (ZERO Generic Filler!)
  return compileDeterministicGame(input)
}

/**
 * Natural-language iterative refinement on Engine A deterministic DSL games!
 */
export function refineDeterministicGame(game: ForgedGameItem, tweakPrompt: string): ForgedGameItem {
  const t = tweakPrompt.trim()
  if (!t) return game
  const next: ForgedGameItem = {
    ...game,
    htmlCode: undefined,
    dslSpec: {
      ...game.dslSpec,
      terminalTasks: game.dslSpec.terminalTasks ? [...game.dslSpec.terminalTasks] : undefined,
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
 * Async AI-Powered Iterative Refinement for Engine A DSL (falls back cleanly to `refineDeterministicGame`).
 */
export async function refineGameDslWithAi(game: ForgedGameItem, tweakPrompt: string): Promise<ForgedGameItem> {
  const t = tweakPrompt.trim()
  if (!t) return game
  const localRefined = refineDeterministicGame(game, t)

  // Only invoke AI when user asks for substantive content/rule changes (not pure speed/theme tweaks)
  const needsContentRewrite = !/^(?:加快|放慢|加速|减速|换|切换)(?:速度|节奏|画风|风格)?$/.test(t)
  if (!needsContentRewrite) return localRefined

  try {
    const res = await api.generateGameWithAi({
      topicPrompt: game.topicPrompt,
      subject: game.subject,
      templateId: game.templateId,
      artStyle: localRefined.artStyle,
      difficulty: localRefined.difficulty,
      outputFormat: 'dsl_json',
      refinementPrompt: t,
      previousDsl: game.dslSpec,
    })
    const validated = validateAiDslSpec(res?.dslSpec, game.templateId, localRefined.dslSpec.speedFactor)
    if (validated) {
      return {
        ...localRefined,
        dslSource: 'backend_ai',
        isOfflineUnmatched: false,
        dslSpec: validated,
      }
    }
  } catch {
    // fallback
  }

  if (isByoAiReady()) {
    const raw = await callByoChatCompletion(
      [
        {
          role: 'system',
          content: `你是学科教育游戏迭代工程师。请根据用户的修改要求改进现有游戏 JSON 剧本。\n${buildDslSchemaPrompt(game.templateId)}`,
        },
        {
          role: 'user',
          content: `原主题：${game.topicPrompt}（${game.subject}）\n当前剧本 JSON：${JSON.stringify(game.dslSpec).slice(0, 1400)}\n用户迭代要求：${t}\n请输出更新后的完整严格 JSON。`,
        },
      ],
      { temperature: 0.45, maxTokens: 1600, timeoutMs: 25000 },
    )
    if (raw) {
      const validated = validateAiDslSpec(extractJsonObject(raw), game.templateId, localRefined.dslSpec.speedFactor)
      if (validated) {
        return {
          ...localRefined,
          dslSource: 'byo_ai',
          isOfflineUnmatched: false,
          dslSpec: validated,
        }
      }
    }
  }

  return localRefined
}

/**
 * Injects a lightweight runtime error catcher into any Engine B HTML5 `srcDoc`
 * so syntax/runtime crashes inside `<iframe sandbox="allow-scripts">` report cleanly
 * to the parent via `AXIOM_GAME_ERROR` for 1-click AI auto-repair!
 */
export function injectSandboxErrorBridge(html: string): string {
  const bridge = `<script>(function(){function reportErr(m){try{window.parent.postMessage({type:'AXIOM_GAME_ERROR',message:String(m||'脚本运行异常').slice(0,220)},'*');}catch(e){}}window.addEventListener('error',function(ev){reportErr(ev.message||(ev.error&&ev.error.message)||'Runtime Error');});window.addEventListener('unhandledrejection',function(ev){reportErr(ev.reason&&(ev.reason.message||ev.reason)||'Unhandled Promise Rejection');});})();</script>`
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n${bridge}`)
  }
  return `${bridge}\n${html}`
}

/**
 * Generates a standalone self-contained single-file HTML5 Canvas game (Engine B local synthesizer fallback)
 * faithfully supporting ALL 5 mechanics (`terminal_lab`, `order_duel`, `param_balance`, `forensics_scan`, `sop_sim`).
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
    terminalTasks: game.dslSpec.terminalTasks || [],
    duelRounds: game.dslSpec.duelRounds || [],
    balanceSpec: game.dslSpec.balanceSpec || null,
    forensicsClues: game.dslSpec.forensicsClues || [],
    sopSteps: game.dslSpec.sopSteps || [],
  }).replace(/<\/script/gi, '<\\/script')

  const rawHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  *{box-sizing:border-box;user-select:none}
  body{margin:0;padding:10px;background:${styleMeta.bg};color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;display:flex;flex-direction:column;gap:8px;min-height:100vh}
  .hud{display:flex;justify-content:space-between;align-items:center;font-size:12px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);padding:7px 10px;border-radius:10px;gap:8px}
  canvas{width:100%;height:186px;border-radius:12px;border:1px solid ${styleMeta.accent}66;background:#040812;display:block;touch-action:none}
  .q{font-size:12px;font-weight:700;text-align:center;color:#fef08a;min-height:18px;line-height:1.4}
  .controls{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  .controls.full{grid-template-columns:1fr}
  button{padding:8px 8px;border-radius:10px;border:1px solid ${styleMeta.accent}88;background:${styleMeta.accent}22;color:#fff;font-weight:700;font-size:11.5px;cursor:pointer;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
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

let done = false, score = 0, combo = 0, flash = 0, hp = 3;
let termIdx = 0, termPicked = null, termOut = '等待选择参数并运行...';
let duelIdx = 0, blockY = 0.14;
let paramA = 26, paramB = 80;
let lens = {x: 0.5, y: 0.5}, foundFaults = [];
let sopDone = [], sopMistakes = 0;

function report(sc, maxSc, summary){
  window.parent.postMessage({type:'AXIOM_GAME_RESULT',score:sc,maxScore:maxSc,summary:summary}, '*');
}

function renderReplay(maxSc, summary){
  done = true;
  ctlEl.className = 'controls';
  ctlEl.innerHTML = '';
  const b1 = document.createElement('button'); b1.textContent = '再玩一局'; b1.onclick = () => initMode();
  const b2 = document.createElement('button'); b2.textContent = '同步战绩'; b2.onclick = () => report(score, maxSc, summary);
  ctlEl.append(b1, b2);
  report(score, maxSc, summary);
}

function loadTerminalTask(){
  const tasks = CFG.terminalTasks;
  if(termIdx >= tasks.length){
    qEl.textContent = '★ 终端实操全部通关！得分 ' + score + '/' + (tasks.length * 100);
    renderReplay(tasks.length * 100, 'HTML5 终端实操通关，得分 ' + score);
    return;
  }
  const tk = tasks[termIdx];
  termPicked = null;
  termOut = '等待选择代码片段运行...';
  statEl.innerHTML = 'HP <b>' + '♥'.repeat(Math.max(0, hp)) + '</b> · 得分 <b>' + score + '</b>';
  qEl.textContent = tk.missionTitle;
  ctlEl.className = 'controls full';
  ctlEl.innerHTML = '';
  tk.options.forEach(opt => {
    const b = document.createElement('button');
    b.textContent = '▶ 运行: ' + opt.code;
    b.onclick = () => {
      if(done) return;
      termPicked = opt;
      termOut = opt.actualOutput;
      if(opt.isCorrect){
        score += 100; combo++; flash = 1;
        msgEl.textContent = '✓ 输出完全匹配！' + opt.explanation;
        termIdx++;
        setTimeout(() => loadTerminalTask(), 700);
      } else {
        hp = Math.max(1, hp - 1); combo = 0; flash = -1;
        msgEl.textContent = '✕ 实际输出: ' + opt.actualOutput + ' ｜ ' + opt.explanation;
        statEl.innerHTML = 'HP <b>' + '♥'.repeat(Math.max(0, hp)) + '</b> · 得分 <b>' + score + '</b>';
      }
    };
    ctlEl.appendChild(b);
  });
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
  const bl = document.createElement('button'); bl.textContent = '◀ ' + r.leftLabel; bl.onclick = () => chooseDuel('left');
  const br = document.createElement('button'); br.textContent = r.rightLabel + ' ▶'; br.onclick = () => chooseDuel('right');
  ctlEl.append(bl, br);
  blockY = 0.14;
}

function chooseDuel(side){
  if(done) return;
  const r = CFG.duelRounds[duelIdx];
  if(!r) return;
  if(side === r.winner){ score += 100; combo++; flash = 1; msgEl.textContent = '✓ ' + r.ruleReason; }
  else { combo = 0; flash = -1; msgEl.textContent = '✕ ' + r.ruleReason; }
  duelIdx++;
  loadDuelRound();
}

function initMode(){
  done = false; score = 0; combo = 0; flash = 0; hp = 3;
  termIdx = 0; termPicked = null; duelIdx = 0; blockY = 0.14;
  paramA = 26; paramB = 80; lens = {x: 0.5, y: 0.5}; foundFaults = []; sopDone = []; sopMistakes = 0;
  msgEl.textContent = CFG.objective;

  if(CFG.templateId === 'terminal_lab' && CFG.terminalTasks.length > 0){
    loadTerminalTask();
  } else if(CFG.templateId === 'sop_sim' && CFG.sopSteps.length > 0){
    const orderIdx = [2, 0, 3, 1].filter(i => i < CFG.sopSteps.length);
    for(let i=0;i<CFG.sopSteps.length;i++){ if(!orderIdx.includes(i)) orderIdx.push(i); }
    qEl.textContent = '分步实验操作台：请按规范顺序依次点击执行步骤';
    statEl.innerHTML = '进度 <b>0/' + CFG.sopSteps.length + '</b>';
    ctlEl.className = 'controls';
    ctlEl.innerHTML = '';
    orderIdx.forEach(i => {
      const st = CFG.sopSteps[i];
      const b = document.createElement('button');
      b.textContent = st.label;
      b.onclick = () => {
        if(done || sopDone.includes(st.id)) return;
        if(st.safeOrder === sopDone.length){
          sopDone.push(st.id); b.disabled = true; b.textContent = '✓ ' + st.label; flash = 1;
          statEl.innerHTML = '进度 <b>' + sopDone.length + '/' + CFG.sopSteps.length + '</b>';
          if(sopDone.length >= CFG.sopSteps.length){
            score = Math.max(60, 100 - sopMistakes * 15);
            qEl.textContent = '★ 实验 SOP 规范完成！得分 ' + score + '/100';
            msgEl.textContent = st.doneNote;
            renderReplay(100, 'HTML5 实验 SOP 通关，得分 ' + score);
          } else { msgEl.textContent = st.doneNote; }
        } else { sopMistakes++; flash = -1; msgEl.textContent = '⚠ 违规预警：' + st.hazardWarning; }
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
      const box = document.createElement('div'); box.className = 'slider-row';
      const top = document.createElement('div'); top.style.display = 'flex'; top.style.justifyContent = 'space-between';
      const valSp = document.createElement('b'); valSp.textContent = initV + '%';
      top.append(document.createTextNode(label), valSp);
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = '10'; inp.max = '95'; inp.value = String(initV);
      inp.oninput = () => { const v = Number(inp.value); valSp.textContent = v + '%'; onCh(v); };
      box.append(top, inp); return box;
    };
    ctlEl.append(mkSlider(bs.paramALabel, paramA, v => { paramA = v; }), mkSlider(bs.paramBLabel, paramB, v => { paramB = v; }));
    const lockBtn = document.createElement('button'); lockBtn.style.gridColumn = 'span 2'; lockBtn.textContent = '锁定稳态参数核验';
    lockBtn.onclick = () => {
      if(paramA >= bs.targetA[0] && paramA <= bs.targetA[1] && paramB >= bs.targetB[0] && paramB <= bs.targetB[1]){
        score = 100; flash = 1; qEl.textContent = '★ 稳态参数校准达标！'; msgEl.textContent = bs.successReason;
        renderReplay(100, 'HTML5 参数平衡校准满分通关');
      } else {
        flash = -1;
        msgEl.textContent = paramA < bs.targetA[0] ? bs.lowAHint : paramA > bs.targetA[1] ? bs.highAHint : bs.badBHint;
      }
    };
    ctlEl.appendChild(lockBtn);
  } else if(CFG.templateId === 'forensics_scan' && CFG.forensicsClues.length > 0){
    const totalF = CFG.forensicsClues.filter(c => c.isFault).length;
    qEl.textContent = '在画布移动扫描镜观察线索，点击卡片揪出 ' + totalF + ' 处漏洞！';
    statEl.innerHTML = '已揪出 <b>0/' + totalF + '</b>';
    ctlEl.className = 'controls full'; ctlEl.innerHTML = '';
    const rst = document.createElement('button'); rst.textContent = '重置扫描镜'; rst.onclick = () => initMode();
    ctlEl.appendChild(rst);
  } else {
    loadDuelRound();
  }
}

cv.addEventListener('pointermove', (e) => {
  if(CFG.templateId !== 'forensics_scan') return;
  const r = cv.getBoundingClientRect();
  lens.x = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
  lens.y = Math.max(0.12, Math.min(0.88, (e.clientY - r.top) / r.height));
});
cv.addEventListener('pointerdown', (e) => {
  if(CFG.templateId !== 'forensics_scan' || done) return;
  const r = cv.getBoundingClientRect();
  const px = e.clientX - r.left, py = e.clientY - r.top;
  lens.x = Math.max(0.08, Math.min(0.92, px / r.width));
  lens.y = Math.max(0.12, Math.min(0.88, py / r.height));
  const cardW = Math.min(138, r.width * 0.43), cardH = 38;
  const totalF = CFG.forensicsClues.filter(c => c.isFault).length;
  for(const c of CFG.forensicsClues){
    if(Math.abs(px - c.x * r.width) <= cardW / 2 + 6 && Math.abs(py - c.y * r.height) <= cardH / 2 + 6){
      if(c.isFault && !foundFaults.includes(c.id)){
        foundFaults.push(c.id); flash = 1;
        statEl.innerHTML = '已揪出 <b>' + foundFaults.length + '/' + totalF + '</b>';
        if(foundFaults.length >= totalF){ score = 100; msgEl.textContent = '★ 全部漏洞揪出！' + c.verdictReason; renderReplay(100, 'HTML5 线索鉴证通关'); }
        else { msgEl.textContent = c.verdictReason; }
      } else if(!c.isFault){ flash = -1; msgEl.textContent = '误判：' + c.verdictReason; }
      return;
    }
  }
});

let lastTs = performance.now();
function loop(now){
  const dt = Math.min(0.04, (now - lastTs) / 1000); lastTs = now;
  const rect = cv.getBoundingClientRect();
  const W = Math.max(260, rect.width), H = Math.max(160, rect.height);
  if(cv.width !== Math.round(W) || cv.height !== Math.round(H)){ cv.width = Math.round(W); cv.height = Math.round(H); }
  ctx.fillStyle = CFG.bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = CFG.accent + '22'; ctx.lineWidth = 1;
  for(let x=0;x<W;x+=24){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
  for(let y=0;y<H;y+=24){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }

  if(CFG.templateId === 'terminal_lab' && CFG.terminalTasks.length > 0){
    const tk = CFG.terminalTasks[Math.min(termIdx, CFG.terminalTasks.length - 1)];
    ctx.fillStyle = '#090e1a'; ctx.strokeStyle = CFG.accent + '88'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(10, 10, W - 20, H - 20, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(24, 24, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(36, 24, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(48, 24, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 10px monospace'; ctx.textAlign = 'left';
    ctx.fillText('live_runner.py', 64, 27);
    const codeLine = tk.codeTemplate.replace('____', termPicked ? termPicked.code : ' [ ? ] ');
    ctx.fillStyle = '#67e8f9'; ctx.font = '700 11.5px monospace';
    ctx.fillText('>>> ' + codeLine.slice(0, 44), 18, 64);
    ctx.fillStyle = '#6ee7b7'; ctx.font = '700 10.5px monospace';
    ctx.fillText('期望输出: ' + tk.expectedOutput, 18, 104);
    ctx.fillStyle = termPicked ? (termPicked.isCorrect ? '#34d399' : '#fca5a5') : '#cbd5e1';
    ctx.fillText('运行输出: ' + termOut.slice(0, 40), 18, 138);
  } else if(CFG.templateId === 'sop_sim' && CFG.sopSteps.length > 0){
    const n = CFG.sopSteps.length, gap = (W*0.76)/Math.max(1,n-1), sx0 = W*0.12, cy = H*0.52;
    ctx.strokeStyle = CFG.accent + '55'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx0, cy); ctx.lineTo(sx0 + gap*(n-1), cy); ctx.stroke();
    CFG.sopSteps.forEach((st, i) => {
      const sx = sx0 + i*gap, ok = sopDone.includes(st.id);
      ctx.fillStyle = ok ? '#10b981' : '#0f172a'; ctx.strokeStyle = ok ? '#6ee7b7' : CFG.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, cy, 16, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ok ? '#04120e' : '#fff'; ctx.font = '800 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(ok ? '✓' : '?', sx, cy + 4);
    });
  } else if(CFG.templateId === 'param_balance' && CFG.balanceSpec){
    const bs = CFG.balanceSpec, px = 20, py = 20, gw = W - 40, gh = H - 36;
    ctx.fillStyle = 'rgba(16,185,129,0.18)'; ctx.fillRect(px, py + gh*0.32, gw, gh*0.36);
    const drawC = (col, val, tgt, ph) => {
      const mid = (tgt[0]+tgt[1])/2, half = Math.max(4,(tgt[1]-tgt[0])/2), norm = (val-mid)/half;
      const base = Math.max(0.1, Math.min(0.9, 0.5 + norm*0.14)), amp = Math.abs(norm)<=1 ? 0.032 : Math.min(0.18, 0.045+(Math.abs(norm)-1)*0.048);
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath();
      for(let i=0;i<=60;i++){ const u=i/60, x=px+u*gw, y=py+gh*(1-Math.max(0.06,Math.min(0.94,base+Math.sin(u*15-now*0.004+ph)*amp))); if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y); }
      ctx.stroke();
    };
    drawC(CFG.accent, paramA, bs.targetA, 0); drawC(CFG.secondary, paramB, bs.targetB, 1.9);
  } else if(CFG.templateId === 'forensics_scan' && CFG.forensicsClues.length > 0){
    const cardW = Math.min(138, W*0.43), cardH = 38;
    CFG.forensicsClues.forEach(c => {
      const cx = c.x*W, cy = c.y*H, fd = foundFaults.includes(c.id);
      ctx.fillStyle = fd ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = fd ? '#ef4444' : CFG.accent+'66'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(cx-cardW/2, cy-cardH/2, cardW, cardH, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(c.label.slice(0, 18), cx, cy + 3);
    });
    const lx = lens.x*W, ly = lens.y*H;
    ctx.strokeStyle = CFG.accent; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(lx, ly, 42, 0, Math.PI*2); ctx.stroke();
  } else if(!done && duelIdx < CFG.duelRounds.length){
    const r = CFG.duelRounds[duelIdx];
    blockY += dt * 0.055 * CFG.speed;
    if(blockY >= 0.82){ flash = -1; combo = 0; msgEl.textContent = '⏱ 超时！' + r.ruleReason; duelIdx++; loadDuelRound(); }
    else {
      const py = 16 + blockY * (H - 66), bw = W * 0.43;
      ctx.fillStyle = CFG.accent + '30'; ctx.strokeStyle = CFG.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(W*0.04, py, bw, 42, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(r.leftLabel.slice(0, 16), W*0.04+bw/2, py+25);
      ctx.fillStyle = CFG.secondary + '30'; ctx.strokeStyle = CFG.secondary;
      ctx.beginPath(); ctx.roundRect(W*0.53, py, bw, 42, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(r.rightLabel.slice(0, 16), W*0.53+bw/2, py+25);
    }
  }
  if(Math.abs(flash) > 0.02){
    ctx.fillStyle = flash > 0 ? 'rgba(16,185,129,'+(flash*0.24)+')' : 'rgba(244,63,94,'+(-flash*0.24)+')';
    ctx.fillRect(0, 0, W, H); flash *= 0.86;
  }
  requestAnimationFrame(loop);
}
initMode();
requestAnimationFrame(loop);
</script>
</body>
</html>`
  return injectSandboxErrorBridge(rawHtml)
}

/**
 * Engine B — AI Freeform Single-File HTML5 Generator with graceful 3-tier fallback + automatic error-bridge injection!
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
      outputFormat: 'html5',
      refinementPrompt,
      previousHtml: game.htmlCode,
    })
    if (res?.htmlCode && /<html|<canvas|<script/i.test(res.htmlCode)) {
      return {
        ...game,
        title: res.title || game.title,
        engineMode: 'ai_html5',
        htmlSource: 'backend_ai',
        isOfflineUnmatched: false,
        htmlCode: injectSandboxErrorBridge(res.htmlCode),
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
            '你是资深 HTML5 教育小游戏工程师（对标港大 Game-Anything）。请只输出完整可运行的单文件 HTML5 代码（<!doctype html>...</html>），严禁外链 CDN 或 alert/confirm，必须内嵌 Canvas 2D 精美动画特效并将真实学科知识编成核心操作规则（绝不做枯燥单选表单）；通关时调用 window.parent.postMessage({type:"AXIOM_GAME_RESULT",score,maxScore,summary},"*")。请确保所有 JS 变量与函数定义完整、无语法报错。',
        },
        {
          role: 'user',
          content: refinementPrompt
            ? `请基于主题「${game.topicPrompt}」（学科：${game.subject}）修复或改进单文件 HTML5 互动小游戏。\n用户迭代/修复要求：${refinementPrompt}\n${game.htmlCode ? `上一版片段参考（前1200字）：${game.htmlCode.slice(0, 1200)}` : ''}`
            : `请为主题「${game.topicPrompt}」（学科：${game.subject}，机制：${game.templateId}，风格：${game.artStyle}，难度：${game.difficulty}）制作单文件 HTML5 互动学习小游戏，画面精美、触控友好。`,
        },
      ],
      { temperature: 0.55, maxTokens: 4200, timeoutMs: 36000 },
    )
    if (html) {
      const fenced = html.match(/```html\s*([\s\S]*?)```/i)
      const extracted = (fenced ? fenced[1] : html).trim()
      if (/<html|<body|<canvas/i.test(extracted)) {
        return {
          ...game,
          engineMode: 'ai_html5',
          htmlSource: 'byo_ai',
          isOfflineUnmatched: false,
          htmlCode: injectSandboxErrorBridge(extracted),
          iterationHistory: refinementPrompt
            ? [...game.iterationHistory, `BYO AI 迭代：${refinementPrompt}`].slice(-8)
            : game.iterationHistory,
        }
      }
    }
  }

  // 3. Zero-config local HTML5 sandbox synthesizer (guaranteed playable for matched packs!)
  if (game.isOfflineUnmatched) return game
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
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
    t?: string
    w?: string
    s?: string
    p?: string
    m?: GameMechanicId
    a?: GameArtStyleId
    d?: GameDifficultyId
    spec?: GameDslSpec
  }
  if (!parsed || !parsed.t || !parsed.spec) {
    throw new Error('游戏口令数据损坏，无法解析')
  }
  return {
    id: `fg-imp-${Date.now().toString(36)}`,
    title: truncateCleanly(parsed.t, 28) || '《导入工坊游戏》',
    worldId: parsed.w || 'axiom',
    subject: parsed.s || '数学',
    topicPrompt: parsed.p || parsed.t,
    templateId: parsed.m || 'order_duel',
    artStyle: parsed.a || 'cyber_neon',
    difficulty: parsed.d || 'standard',
    engineMode: 'canvas_dsl',
    dslSource: 'custom_manual',
    isOfflineUnmatched: false,
    dslSpec: parsed.spec,
    iterationHistory: ['从同学分享口令导入'],
    playCount: 0,
    createdAt: new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
  }
}

export function clearForgedGames(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
