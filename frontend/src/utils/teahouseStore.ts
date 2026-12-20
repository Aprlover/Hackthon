import type { MicroLectureItem } from '../types'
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

export type TeaHouseCategory = 'guide' | 'video' | 'game'
export type TeaHouseCategoryFilter = 'all' | TeaHouseCategory | 'bookmarked' | 'liked'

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

export const TEAHOUSE_DISCIPLINES: Array<{ id: string; label: string; accent: string }> = [
  { id: 'all', label: '全部学科', accent: '#0fb5c8' },
  { id: 'axiom', label: '数学', accent: '#0fb5c8' },
  { id: 'entropy', label: '物理', accent: '#ea580c' },
  { id: 'elementia', label: '化学', accent: '#9333ea' },
  { id: 'cybermatrix', label: 'Python', accent: '#0891b2' },
  { id: 'babel', label: '英语', accent: '#0284c7' },
  { id: 'chronos', label: '历史', accent: '#b45309' },
  { id: 'eden', label: '生物', accent: '#059669' },
  { id: 'terra', label: '地理', accent: '#0d9488' },
  { id: 'ark', label: '建筑学', accent: '#e11d48' },
]

export interface TeaHousePost {
  id: string
  author: string
  /** 9-discipline worldId ('axiom' | 'entropy' | ... | 'general') */
  worldId: string
  topic: Exclude<TeaHouseTopic, 'all'>
  category: TeaHouseCategory
  title: string
  content: string
  formula?: string
  imageDataUrl?: string
  /** 16:9 cover thumbnail for videos & forged games (uploaded or captured from video/game frame) */
  coverDataUrl?: string
  /** External video URL (Bilibili BV/search/MP4) or backend stream */
  videoUrl?: string
  /** Extracted Bilibili BVID for inline embed preview */
  videoBvid?: string
  /** Local short video stored in IndexedDB (`teahouseVideoDb.ts`) */
  localVideoId?: string
  /** Playable forged game share code (`AXIOM-GAME:...`) */
  gameCode?: string
  /** Verified teacher micro-lecture aggregated from GET /api/teacher/videos */
  verifiedTeacher?: boolean
  teacherLecture?: MicroLectureItem
  tags?: string[]
  likes: number
  bookmarks: number
  likedByMe?: boolean
  bookmarkedByMe?: boolean
  createdAt: string
  isMine?: boolean
  featured?: boolean
  serverId?: string
}

const STORAGE_KEY = 'axiom_teahouse_posts_v2'
const LEGACY_STORAGE_KEY = 'axiom_teahouse_posts_v1'
const NICKNAME_KEY = 'axiom_teahouse_nickname_v1'

export function extractBilibiliBvid(url?: string): string | undefined {
  if (!url) return undefined
  const m = url.match(/BV[0-9A-Za-z]{10}/)
  return m ? m[0] : undefined
}

/** Strictly allow only http://, https://, or relative /api/ URLs (blocks javascript:/data:/vbscript: XSS!) */
export function sanitizeSafeExternalUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/api/')) {
    return trimmed
  }
  return undefined
}

export function isDirectPlayableVideoUrl(url?: string): boolean {
  if (!url) return false
  return /\.(mp4|webm|ogg)(?:[?#].*)?$/i.test(url)
}

export function getDisciplineLabel(worldId: string): string {
  return TEAHOUSE_DISCIPLINES.find((d) => d.id === worldId)?.label || '通识'
}

export function getDisciplineAccent(worldId: string): string {
  return TEAHOUSE_DISCIPLINES.find((d) => d.id === worldId)?.accent || '#0fb5c8'
}

/** Strict heat score = likes + bookmarks (Req 7: 按点赞和收藏总数降序排列) */
export function getTeaHouseHeatScore(post: Pick<TeaHousePost, 'likes' | 'bookmarks'>): number {
  return (post.likes || 0) + (post.bookmarks || 0)
}

export function sortTeaHousePostsByHeat(posts: TeaHousePost[]): TeaHousePost[] {
  return [...posts].sort((a, b) => {
    const diff = getTeaHouseHeatScore(b) - getTeaHouseHeatScore(a)
    if (diff !== 0) return diff
    if (b.likes !== a.likes) return b.likes - a.likes
    return (b.featured ? 1 : 0) - (a.featured ? 1 : 0)
  })
}

const SEED_POSTS: TeaHousePost[] = [
  {
    id: 'seed-chain-onion',
    author: '计科23·阿白',
    worldId: 'axiom',
    topic: 'derivative',
    category: 'guide',
    title: '链式求导「剥洋葱」防漏乘口诀（期末提分必背）',
    content:
      '凡是看到复合函数，先用铅笔把内层框出来当作 u，最外层求导后立刻补乘 u 的导数。我之前十道错八道都是忘了把 sin(x^2) 里那个 2x 乘出来！',
    formula: '\\frac{d}{dx}[\\sin(x^2)] = \\cos(x^2) \\cdot 2x',
    tags: ['链式法则', '期末高分', '防漏乘'],
    likes: 68,
    bookmarks: 54,
    createdAt: '精选置顶',
    featured: true,
  },
  {
    id: 'seed-video-3b1b-calc',
    author: '示例学习卡片（合成演示）',
    worldId: 'axiom',
    topic: 'derivative',
    category: 'video',
    title: '【原创演示微课】导数几何直觉与链式法则可视化',
    content:
      '以割线趋近切线的动画直觉拆解导数与链式法则：外层变化率 × 内层变化率（本条目为合规合成演示微课，内置离线分镜动画，不转载第三方版权视频）。',
    coverDataUrl: '/assets/bg_axiom_city.jpg',
    teacherLecture: {
      videoId: 'seed-micro-calc-chain',
      title: '导数几何直觉与链式法则可视化',
      topic: 'derivative',
      sourceType: 'ai_storyboard',
      teacherVerified: true,
      notice: '知汐原创合成演示微课，内置分镜动画离线可播，不涉及第三方版权视频。',
      scenes: [
        {
          durationSec: 5,
          heading: '1. 导数的几何直觉：割线逼近切线',
          latex: "f'(x) = \\lim_{\\Delta x \\to 0} \\frac{f(x + \\Delta x) - f(x)}{\\Delta x}",
          narration: '当横坐标增量 Δx 不断缩小时，割线斜率极限就是该点切线的瞬时变化率。',
          callout: '核心直觉：导数 = 局部线性放大倍率',
        },
        {
          durationSec: 6,
          heading: '2. 链式法则：外层变化率 × 内层变化率',
          latex: '\\frac{d}{dx}[\\sin(x^2)] = \\cos(x^2) \\cdot 2x',
          narration: '把内层 u = x² 看作中间齿轮，x 变动带动 u 变动 2x 倍，u 再带动 sin(u) 变动 cos(u) 倍。',
          callout: '防漏乘铁律：剥完外层立刻补乘内层导数',
        },
        {
          durationSec: 5,
          heading: '3. 人类手写习惯与符号验算对齐',
          latex: '2x \\cos x^2 = 2x \\cdot \\cos(x^2)',
          narration: '手写拍照时允许省略乘号和括号，知汐符号引擎会自动按数学习惯对齐并验算等价性。',
        },
      ],
    },
    tags: ['原创演示', '可视化', '导数直觉'],
    likes: 92,
    bookmarks: 85,
    createdAt: '高分视频榜',
    featured: true,
  },
  {
    id: 'seed-chem-titration-sop',
    author: '化学系·林汐',
    worldId: 'elementia',
    topic: 'general',
    category: 'guide',
    title: '酸碱中和滴定「误差偏高/偏低」三秒秒杀表',
    content:
      '全看公式 c(测)=c(标)·ΔV/V(酸)：① 滴定管未用标准液润洗 → 标准液被稀释 → ΔV偏大 → 偏高；② 锥形瓶误用待测液润洗 → 待测溶质变多 → 偏高；③ 滴定管 0 刻度在上，读数「俯小仰大」，初仰终俯会让 ΔV 偏小 → 偏低！',
    formula: 'c_{\\text{测}} = \\frac{c_{\\text{标}}(V_2 - V_1)}{V_{\\text{酸}}}',
    tags: ['酸碱滴定', '误差分析', '实验满分'],
    likes: 61,
    bookmarks: 49,
    createdAt: '今天 16:20',
    featured: true,
  },
  {
    id: 'seed-ibp-liate',
    author: '理学院·小周',
    worldId: 'axiom',
    topic: 'indefinite_integral',
    category: 'guide',
    title: '分部积分谁放进 d 后面？记住「反对幂指三」',
    content:
      '排在越靠后的函数越容易凑进微分 d 里面：三角函数和指数函数最先凑，反三角和对数函数死死留在外面当 u，基本不会越算越复杂。',
    formula: '\\int u\\,dv = uv - \\int v\\,du',
    tags: ['分部积分', '口诀'],
    likes: 53,
    bookmarks: 41,
    createdAt: '昨天 21:30',
    featured: true,
  },
  {
    id: 'seed-video-py-algo',
    author: '示例学习卡片（合成演示）',
    worldId: 'cybermatrix',
    topic: 'general',
    category: 'video',
    title: '【原创演示微课】Python 空值 None 陷阱与 O(n log n) 复杂度拆解',
    content:
      '写业务代码和刷机试题千万别用 if not x 判断空值，真零值 0 会被误杀！内置分镜精讲分治排序复杂度差异（合规合成演示卡片）。',
    coverDataUrl: '/assets/minigames/cybermatrix.jpg',
    teacherLecture: {
      videoId: 'seed-micro-py-algo',
      title: 'Python None 判空与分治复杂度拆解',
      topic: 'limit',
      sourceType: 'ai_storyboard',
      teacherVerified: true,
      hideMathDiagram: true,
      notice: '知汐原创合成演示微课，内置分镜离线可播。',
      scenes: [
        {
          durationSec: 5,
          heading: '1. 为什么不能用 if not x 判断空值',
          latex: 'x = 0 \\implies \\text{bool}(x) = \\text{False},\\quad (x \\text{ is None}) = \\text{False}',
          narration: '在 Python 中 0、空字符串和空列表的布尔值都是 False，判空必须使用 is None。',
          callout: '工程铁律：判空永远写 if x is None',
        },
        {
          durationSec: 5,
          heading: '2. 归并排序为什么是 O(n log n)',
          latex: 'T(n) = 2T(n/2) + O(n) \\implies T(n) = O(n \\log n)',
          narration: '递归树共有 log₂n 层，每层线性归并代价为 O(n)，总时间复杂度为 O(n log n)。',
        },
      ],
    },
    tags: ['原创演示', 'Python', '时间复杂度'],
    likes: 47,
    bookmarks: 39,
    createdAt: '昨天 18:10',
  },
  {
    id: 'seed-bio-microscope',
    author: '生科院·清禾',
    worldId: 'eden',
    topic: 'general',
    category: 'guide',
    title: '光学显微镜「高倍镜绝不碰粗准焦」+ 倒像移动口诀',
    content:
      '实操考试两大必考扣分点：① 像偏哪边，玻片就往哪边移（「偏哪移哪」，因为成倒立虚像）；② 切到 40× 高倍物镜后工作距离极短，误转粗准焦必压碎玻片，只许微调细准焦螺旋！',
    tags: ['显微镜SOP', '质壁分离', '实验实操'],
    likes: 45,
    bookmarks: 36,
    createdAt: '2天前',
  },
  {
    id: 'seed-phys-projectile',
    author: '物理学院·熵火观察员',
    worldId: 'entropy',
    topic: 'general',
    category: 'guide',
    title: '斜抛运动与机械能守恒盲算两步法',
    content:
      '水平方向匀速 x = v₀cosθ·t，竖直方向匀变速 y = v₀sinθ·t - ½gt²。最高点竖直速度为 0 但水平速度仍为 v₀cosθ，因此动能不为 0！',
    formula: 'y = x\\tan\\theta - \\frac{g x^2}{2 v_0^2 \\cos^2\\theta}',
    tags: ['斜抛', '机械能守恒', '大学物理'],
    likes: 38,
    bookmarks: 31,
    createdAt: '2天前',
  },
  {
    id: 'seed-video-english-rabbit',
    author: '示例学习卡片（合成演示）',
    worldId: 'babel',
    topic: 'general',
    category: 'video',
    title: '【原创演示微课】大学英语长难句与定语从句拆分法',
    content:
      '四六级与考研阅读碰到长难句时，先用括号划出 that/which 修饰从句，剩下的主谓宾主干瞬间清晰（本条目为合规合成演示微课）。',
    coverDataUrl: '/assets/minigames/babel.jpg',
    teacherLecture: {
      videoId: 'seed-micro-eng-clause',
      title: '大学英语长难句主干拆分法',
      topic: 'derivative',
      sourceType: 'ai_storyboard',
      teacherVerified: true,
      hideMathDiagram: true,
      notice: '知汐原创合成演示微课，内置分镜离线可播。',
      scenes: [
        {
          durationSec: 5,
          heading: '1. 找谓语动词，先剥离修饰外壳',
          latex: '\\text{Subject} + [\\text{which / that clause}] + \\text{Main Verb} + \\text{Object}',
          narration: '先给介词短语和 that/which 引导的定语从句打括号，立刻定位真正的主句谓语。',
          callout: '四六级 / 考研阅读提速关键：先抓主谓宾，再回填定状补',
        },
        {
          durationSec: 5,
          heading: '2. 区分限制性与非限制性定语从句',
          latex: '\\text{Non-restrictive: } \\dots,\\; \\text{which} + \\text{Verb}',
          narration: '逗号后的 which 可指代前面整件事，翻译时常拆成并列分句更符合中文语序。',
        },
      ],
    },
    tags: ['原创演示', '长难句', '定语从句'],
    likes: 56,
    bookmarks: 48,
    createdAt: '3天前',
    featured: true,
  },
  {
    id: 'seed-geo-contour',
    author: '地科院·等高线猎人',
    worldId: 'terra',
    topic: 'general',
    category: 'guide',
    title: '等高线地形选线铁律：「凸高为谷、凸低为脊、密陡疏缓」',
    content:
      '野外宿营或修路绝对避开等高线向高海拔凸出的 V 形山谷（暴雨必成山洪旧河槽），也避开密集重叠的陡崖，优先走两峰之间稀疏平缓的鞍部！',
    tags: ['等高线', '洋流', '地理高分'],
    likes: 34,
    bookmarks: 27,
    createdAt: '3天前',
  },
  {
    id: 'seed-ark-truss',
    author: '建筑学院·守桥学徒',
    worldId: 'ark',
    topic: 'general',
    category: 'guide',
    title: '桁架桥梁静力速判：上弦受压、下弦受拉、零杆秒删',
    content:
      '简支跨海桁架承受向下车重时，上弦杆件被挤压（橙红受压，防压杆失稳屈曲），下弦桥面杆件被拉紧（青蓝受拉）。用三角形闭环传力到两岸桥台才能大幅降低跨中挠度！',
    formula: '\\sum F_x = 0,\\quad \\sum F_y = 0,\\quad \\sum M = 0',
    tags: ['结构力学', '桁架静力', '建筑学'],
    likes: 31,
    bookmarks: 25,
    createdAt: '4天前',
  },
  {
    id: 'seed-history-song',
    author: '历史系·检档人',
    worldId: 'chronos',
    topic: 'general',
    category: 'guide',
    title: '史料鉴伪与中外时间轴速记：宋代科技 vs 哥伦布大交换',
    content:
      '考题常把明代中后期才传入的美洲作物（玉米、番薯、马铃薯、辣椒）安插在唐宋古籍里当干扰项！而交子（北宋益州）与毕昇泥活字（北宋庆历年间）才是地道宋代实证。',
    tags: ['史料鉴伪', '时间轴', '高分避坑'],
    likes: 29,
    bookmarks: 22,
    createdAt: '4天前',
  },
]

function normalizePost(raw: Partial<TeaHousePost>): TeaHousePost {
  const videoUrl = sanitizeSafeExternalUrl(raw.videoUrl)
  return {
    id: raw.id || `post-${Date.now().toString(36)}`,
    author: raw.author || '阿克西姆棋手',
    worldId: raw.worldId || 'axiom',
    topic: (raw.topic as Exclude<TeaHouseTopic, 'all'>) || 'general',
    category: raw.category || (raw.gameCode ? 'game' : videoUrl || raw.localVideoId ? 'video' : 'guide'),
    title: raw.title || '学习心得',
    content: raw.content || '',
    formula: raw.formula,
    imageDataUrl: raw.imageDataUrl,
    coverDataUrl: raw.coverDataUrl,
    videoUrl,
    videoBvid: raw.videoBvid || extractBilibiliBvid(videoUrl),
    localVideoId: raw.localVideoId,
    gameCode: raw.gameCode,
    verifiedTeacher: Boolean(raw.verifiedTeacher),
    teacherLecture: raw.teacherLecture,
    tags: Array.isArray(raw.tags) ? raw.tags : undefined,
    likes: typeof raw.likes === 'number' ? raw.likes : 0,
    bookmarks: typeof raw.bookmarks === 'number' ? raw.bookmarks : 0,
    likedByMe: Boolean(raw.likedByMe),
    bookmarkedByMe: Boolean(raw.bookmarkedByMe),
    createdAt: raw.createdAt || '刚刚',
    isMine: Boolean(raw.isMine),
    featured: Boolean(raw.featured),
    serverId: raw.serverId,
  }
}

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
  const seedById = new Map(SEED_POSTS.map((p) => [p.id, p]))
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) {
        let migrated = false
        const refreshed = parsed.map((item) => {
          const normalized = normalizePost(item as Partial<TeaHousePost>)
          const latestSeed = seedById.get(normalized.id)
          if (latestSeed) {
            // Refresh cached seed posts so old third-party video embeds are cleanly replaced on upgrade.
            if (
              normalized.title !== latestSeed.title ||
              normalized.videoUrl !== latestSeed.videoUrl ||
              normalized.videoBvid !== latestSeed.videoBvid ||
              JSON.stringify(normalized.teacherLecture?.scenes) !== JSON.stringify(latestSeed.teacherLecture?.scenes) ||
              Boolean(normalized.teacherLecture?.hideMathDiagram) !== Boolean(latestSeed.teacherLecture?.hideMathDiagram)
            ) {
              migrated = true
            }
            return normalizePost({
              ...latestSeed,
              likes: Math.max(latestSeed.likes, normalized.likes),
              bookmarks: Math.max(latestSeed.bookmarks, normalized.bookmarks),
              likedByMe: normalized.likedByMe,
              bookmarkedByMe: normalized.bookmarkedByMe,
            })
          }
          return normalized
        })
        const sorted = sortTeaHousePostsByHeat(refreshed)
        if (migrated) saveTeaHousePosts(sorted)
        return sorted
      }
    }
    // Migrate legacy v1 user posts on first upgrade while adding rich 9-discipline seed posts!
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY)
    let migratedUserPosts: TeaHousePost[] = []
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw)
      if (Array.isArray(legacyParsed)) {
        migratedUserPosts = legacyParsed
          .filter((p: Partial<TeaHousePost>) => p.isMine)
          .map((p: Partial<TeaHousePost>) => normalizePost(p))
      }
    }
    const merged = sortTeaHousePostsByHeat([...migratedUserPosts, ...SEED_POSTS])
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
    return merged
  } catch {
    return sortTeaHousePostsByHeat(SEED_POSTS)
  }
}

export function saveTeaHousePosts(posts: TeaHousePost[]): void {
  // Never persist transient aggregated teacher lecture cards inside localStorage
  const persistable = posts.filter((p) => !p.id.startsWith('teacher-lec-'))
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable))
  } catch {
    try {
      const compact = persistable.map((p, idx) =>
        idx > 8 ? { ...p, imageDataUrl: undefined, coverDataUrl: p.coverDataUrl?.startsWith('data:') ? undefined : p.coverDataUrl } : p,
      )
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact))
    } catch {
      // ignore
    }
  }
}

export function clearTeaHouseUserCache(): void {
  try {
    localStorage.removeItem(LECTURE_MARKS)
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(LEGACY_STORAGE_KEY)
  } catch {
    // ignore
  }
}

const LECTURE_MARKS = 'axiom_lecture_reactions_v1'
function lectureMarks(): Record<string, { likedByMe?: boolean; bookmarkedByMe?: boolean }> {
  try { return JSON.parse(localStorage.getItem(LECTURE_MARKS) || '{}') || {} }
  catch { return {} }
}

export function markLecture(id: string, action: 'likedByMe' | 'bookmarkedByMe', value: boolean) {
  const marks = lectureMarks()
  marks[id] = { ...marks[id], [action]: value }
  try { localStorage.setItem(LECTURE_MARKS, JSON.stringify(marks)) } catch { /* session only */ }
}

/** Convert backend teacher verified MicroLectureItem into a TeaHouse video card */
export function microLectureToTeaHousePost(lec: MicroLectureItem): TeaHousePost {
  const marks = lectureMarks()[`teacher-lec-${lec.videoId}`]
  return {
    id: `teacher-lec-${lec.videoId}`,
    author: lec.teacherVerified ? '教师核验微课' : '课程微课库',
    worldId: 'axiom',
    topic:
      lec.topic === 'extrema'
        ? 'monotonicity_extrema'
        : lec.topic === 'inflection'
          ? 'concavity_inflection'
          : (lec.topic as Exclude<TeaHouseTopic, 'all'>),
    category: 'video',
    title: `【教师核验微课】${lec.title}`,
    content:
      lec.notice ||
      (lec.scenes && lec.scenes.length > 0
        ? `包含 ${lec.scenes.length} 幕 3B1B 黑板分镜讲义，可直接在茶馆内播放学习。`
        : '由任课教师核验发布的微积分高分精讲视频。'),
    videoUrl: lec.videoUrl,
    videoBvid: extractBilibiliBvid(lec.videoUrl),
    verifiedTeacher: lec.teacherVerified,
    teacherLecture: lec,
    tags: ['教师核验', '微课视频'],
    likedByMe: !!marks?.likedByMe,
    bookmarkedByMe: !!marks?.bookmarkedByMe,
    likes: (lec.teacherVerified ? 48 : 20) + Number(!!marks?.likedByMe),
    bookmarks: (lec.teacherVerified ? 38 : 15) + Number(!!marks?.bookmarkedByMe),
    createdAt: lec.updatedAt ? lec.updatedAt.slice(0, 10) : '官方微课',
    featured: lec.teacherVerified,
  }
}

/** Merge backend `/api/teahouse/posts` records into local posts cleanly */
export function mergeRemoteTeaHousePosts(
  localPosts: TeaHousePost[],
  remoteRaw: Array<Record<string, unknown>>,
): TeaHousePost[] {
  const byId = new Map<string, TeaHousePost>()
  localPosts.forEach((p) => byId.set(p.serverId || p.id, p))
  remoteRaw.forEach((r) => {
    const remoteId = String(r.id || r.postId || '')
    if (!remoteId) return
    const existing = byId.get(remoteId)
    const normalized = normalizePost({
      ...existing,
      id: existing?.id || `srv-${remoteId}`,
      serverId: remoteId,
      author: String(r.author || '同学分享'),
      worldId: String(r.worldId || 'axiom'),
      topic: (String(r.topic || 'general') as Exclude<TeaHouseTopic, 'all'>),
      category: (String(r.category || 'guide') as TeaHouseCategory),
      title: String(r.title || '高分秘籍'),
      content: String(r.content || ''),
      formula: typeof r.formula === 'string' ? r.formula : undefined,
      videoUrl: typeof r.videoUrl === 'string' ? r.videoUrl : undefined,
      gameCode: typeof r.gameCode === 'string' ? r.gameCode : undefined,
      likes: typeof r.likes === 'number' ? r.likes : existing?.likes || 1,
      bookmarks: typeof r.bookmarks === 'number' ? r.bookmarks : existing?.bookmarks || 0,
      tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : existing?.tags,
      likedByMe: typeof r.likedByMe === 'boolean' ? r.likedByMe : existing?.likedByMe,
      bookmarkedByMe: typeof r.bookmarkedByMe === 'boolean' ? r.bookmarkedByMe : existing?.bookmarkedByMe,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : '云端同步',
    })
    byId.set(remoteId, normalized)
  })
  return sortTeaHousePostsByHeat(Array.from(byId.values()))
}

/** Convert user formula input (either raw LaTeX with `\` or human math like `2xcos(x^2)`) into clean KaTeX */
export function formatFormulaToLatex(raw?: string): string {
  const s = (raw || '').trim()
  if (!s) return ''
  if (s.includes('\\') || s.includes('{')) return s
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

/** Encode a TeaHousePost (text + formula + discipline + video/game link) into a compact Share Code */
export function encodeTeaHouseCode(post: TeaHousePost): string {
  const payload = {
    a: post.author,
    w: post.worldId,
    t: post.topic,
    k: post.category,
    h: post.title,
    c: post.content,
    f: post.formula || '',
    v: post.videoUrl || '',
    g: post.gameCode || '',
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
    w?: string
    t?: string
    k?: TeaHouseCategory
    h?: string
    c?: string
    f?: string
    v?: string
    g?: string
  }
  if (!obj.h || !obj.c) {
    throw new Error('口令内容不完整，无法解析心得卡片')
  }
  const validTopics = new Set<string>(TEAHOUSE_TOPICS.map((x) => x.id).filter((x) => x !== 'all'))
  const topic = (obj.t && validTopics.has(obj.t) ? obj.t : 'general') as Exclude<TeaHouseTopic, 'all'>
  return normalizePost({
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: (obj.a || '同校棋友').slice(0, 18),
    worldId: obj.w || 'axiom',
    topic,
    category: obj.k || (obj.g ? 'game' : obj.v ? 'video' : 'guide'),
    title: obj.h.slice(0, 50),
    content: obj.c.slice(0, 500),
    formula: obj.f ? obj.f.slice(0, 180) : undefined,
    videoUrl: sanitizeSafeExternalUrl(obj.v ? obj.v.slice(0, 260) : undefined),
    gameCode: obj.g || undefined,
    likes: 1,
    bookmarks: 1,
    likedByMe: false,
    bookmarkedByMe: true,
    createdAt: '刚刚导入',
    isMine: true,
  })
}
