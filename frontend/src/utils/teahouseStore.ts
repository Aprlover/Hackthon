import { normalizeHumanInputToSympy, sympyToHumanLatex } from './mathFormat'

export type TeaHouseTopic =
  | 'all'
  | 'derivative'
  | 'higher_derivative'
  | 'monotonicity_extrema'
  | 'concavity_inflection'
  | 'definite_integral'
  | 'indefinite_integral'
  | 'limit'
  | 'general'

export interface TeaHouseTopicMeta {
  id: TeaHouseTopic
  label: string
}

export const TEAHOUSE_TOPICS: TeaHouseTopicMeta[] = [
  { id: 'all', label: '全部' },
  { id: 'derivative', label: '求导' },
  { id: 'higher_derivative', label: '高阶导' },
  { id: 'monotonicity_extrema', label: '单调极值' },
  { id: 'concavity_inflection', label: '凹凸拐点' },
  { id: 'definite_integral', label: '定积分' },
  { id: 'indefinite_integral', label: '不定积分' },
  { id: 'limit', label: '极限' },
  { id: 'general', label: '综合避坑' },
]

export interface TeaHousePost {
  id: string
  author: string
  topic: Exclude<TeaHouseTopic, 'all'>
  title: string
  content: string
  formula?: string
  imageDataUrl?: string
  likes: number
  likedByMe?: boolean
  createdAt: string
  isMine?: boolean
  featured?: boolean
}

const STORAGE_KEY = 'axiom_teahouse_posts_v1'
const NICKNAME_KEY = 'axiom_teahouse_nickname_v1'

const SEED_POSTS: TeaHousePost[] = [
  {
    id: 'seed-chain-onion',
    author: '计科23·阿白',
    topic: 'derivative',
    title: '链式求导「剥洋葱」防漏乘口诀',
    content:
      '凡是看到复合函数，先用铅笔把内层框出来当作 u，最外层求导后立刻补乘 u 的导数。我之前十道错八道都是忘了把 sin(x^2) 里那个 2x 乘出来！',
    formula: "\\frac{d}{dx}[\\sin(x^2)] = \\cos(x^2) \\cdot 2x",
    likes: 42,
    createdAt: '今天 18:10',
    featured: true,
  },
  {
    id: 'seed-ibp-liate',
    author: '理学院·林汐',
    topic: 'indefinite_integral',
    title: '分部积分谁放进 d 后面？记住「反对幂指三」',
    content:
      '排在越靠后的函数越容易凑进微分 d 里面：三角函数和指数函数最先凑，反三角和对数函数死死留在外面当 u，基本不会越算越复杂。',
    formula: '\\int u\\,dv = uv - \\int v\\,du',
    likes: 37,
    createdAt: '今天 16:45',
    featured: true,
  },
  {
    id: 'seed-extrema-sign',
    author: '自动化·棋魂',
    topic: 'monotonicity_extrema',
    title: '驻点不一定是极值！一定要画导数正负号表',
    content:
      '像 f(x)=x^3 在 x=0 处一阶导为 0，但左右两边导数都是正的，所以不是极值点而是拐点。做完 f\'(x)=0 顺手在数轴上标正负，10秒避免掉进经典陷阱。',
    formula: "f'(x) = 3x^2 \\ge 0 \\;(\\text{无极值})",
    likes: 29,
    createdAt: '昨天 21:30',
    featured: true,
  },
  {
    id: 'seed-def-sym',
    author: '数理实验班·小周',
    topic: 'definite_integral',
    title: '对称区间定积分先看奇偶性，直接砍半秒杀',
    content:
      '只要积分上下限是 [-a, a]，第一时间拆成奇函数和偶函数两项：奇函数部分直接归零，偶函数变 2 倍 [0, a]，考试能省一半草稿纸。',
    formula: '\\int_{-a}^{a} (x^3\\cos x + x^2)\\,dx = 2\\int_{0}^{a} x^2\\,dx',
    likes: 24,
    createdAt: '昨天 19:05',
  },
  {
    id: 'seed-limit-equiv',
    author: '信电·阿远',
    topic: 'limit',
    title: '等价无穷小替换铁律：乘除随便换，加减先别碰',
    content:
      '做极限题最容易手快把 (tan x - sin x) 里的两项都换成 x 直接得 0！遇到加减法先提取公因式 sin x(1/cos x - 1)，变成乘除结构后再用等价无穷小稳如泰山。',
    formula: '\\lim_{x\\to 0}\\frac{\\tan x - \\sin x}{x^3} = \\frac{1}{2}',
    likes: 31,
    createdAt: '2天前',
  },
]

export function getTopicLabel(topic: TeaHouseTopic): string {
  return TEAHOUSE_TOPICS.find((t) => t.id === topic)?.label || '综合避坑'
}

export function loadTeaHouseNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) || ''
  } catch {
    return ''
  }
}

export function saveTeaHouseNickname(name: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, name.trim())
  } catch {
    // ignore storage quota errors
  }
}

export function loadTeaHousePosts(): TeaHousePost[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_POSTS))
      return SEED_POSTS
    }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as TeaHousePost[]
    }
  } catch {
    // fallback to seed
  }
  return SEED_POSTS
}

export function saveTeaHousePosts(posts: TeaHousePost[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(posts))
  } catch {
    // If localStorage is tight (e.g. multiple large images), strip oldest images gracefully
    try {
      const compact = posts.map((p, idx) => (idx > 6 ? { ...p, imageDataUrl: undefined } : p))
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact))
    } catch {
      // ignore
    }
  }
}

/** Convert user formula input (either raw LaTeX with `\` or human math like `2xcos(x^2)`) into clean KaTeX */
export function formatFormulaToLatex(raw?: string): string {
  const s = (raw || '').trim()
  if (!s) return ''
  // Already contains LaTeX commands or subscripts/superscript braces
  if (s.includes('\\') || s.includes('{')) return s
  // Handle simple `lhs = rhs` equations gracefully
  if (s.includes('=')) {
    return s
      .split('=')
      .map((part) => {
        const norm = normalizeHumanInputToSympy(part)
        return norm ? sympyToHumanLatex(norm) : part.trim()
      })
      .join(' = ')
  }
  const norm = normalizeHumanInputToSympy(s)
  return norm ? sympyToHumanLatex(norm) : s
}

/** Compress uploaded handwritten note photo into lightweight JPEG data URL (< ~90KB) */
export function compressNoteImage(file: File, maxDim = 760): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片格式不支持'))
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('画布初始化失败'))
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

/** Encode a TeaHousePost (text + formula + topic) into a compact cross-phone Share Code */
export function encodeTeaHouseCode(post: TeaHousePost): string {
  const payload = {
    a: post.author,
    t: post.topic,
    h: post.title,
    c: post.content,
    f: post.formula || '',
  }
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  bytes.forEach((b) => {
    bin += String.fromCharCode(b)
  })
  return `AXIOM-TEA:${btoa(bin)}`
}

/** Decode a classmate's `AXIOM-TEA:...` Share Code into a TeaHousePost */
export function decodeTeaHouseCode(rawCode: string): TeaHousePost {
  const cleaned = rawCode.trim()
  const idx = cleaned.indexOf('AXIOM-TEA:')
  if (idx === -1) {
    throw new Error('口令格式不正确，请粘贴以 AXIOM-TEA: 开头的茶馆口令')
  }
  const b64 = cleaned.slice(idx + 'AXIOM-TEA:'.length).replace(/\s+/g, '')
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  const obj = JSON.parse(new TextDecoder().decode(bytes)) as {
    a?: string
    t?: string
    h?: string
    c?: string
    f?: string
  }
  if (!obj.h || !obj.c) {
    throw new Error('口令内容不完整，无法解析心得卡片')
  }
  const validTopics = new Set<string>(TEAHOUSE_TOPICS.map((x) => x.id).filter((x) => x !== 'all'))
  const topic = (obj.t && validTopics.has(obj.t) ? obj.t : 'general') as Exclude<TeaHouseTopic, 'all'>
  return {
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: (obj.a || '同校棋友').slice(0, 18),
    topic,
    title: obj.h.slice(0, 50),
    content: obj.c.slice(0, 500),
    formula: obj.f ? obj.f.slice(0, 180) : undefined,
    likes: 1,
    likedByMe: false,
    createdAt: '刚刚导入',
    isMine: true,
  }
}
