/**
 * Modular Achievement System (Req 2 — 秩序勋章墙 & 可佩戴称号)
 * Tracks ~20 tiered badges across disciplines, zero-accident experimental SOPs,
 * exam study streaks, courseware summarization, Game Forge creation, and TeaHouse sharing.
 */

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'legendary'
export type AchievementCategory = 'discipline' | 'lab' | 'study' | 'creation'

export interface AchievementDef {
  id: string
  name: string
  titleReward: string
  description: string
  category: AchievementCategory
  tier: AchievementTier
  icon: string
  target: number
}

export interface AchievementProgressRecord {
  unlockedAt?: string
  progress: number
}

export interface AchievementState {
  records: Record<string, AchievementProgressRecord>
  equippedTitleId: string | null
  counters: Record<string, number>
}

const STORAGE_KEY = 'axiom_v6_achievements'

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  // === 1. 学科征服 (Discipline Mastery) ===
  {
    id: 'math_first_clear',
    name: '第一道实证切线',
    titleReward: '初阶校准师',
    description: '在阿克西姆城邦完成首场微积分棋局或攻克首道 SymPy 验算题',
    category: 'discipline',
    tier: 'bronze',
    icon: '∫',
    target: 1,
  },
  {
    id: 'math_ten_solved',
    name: '符号破壁者',
    titleReward: '微积分演算家',
    description: '累计攻克 10 道一元微积分验算题',
    category: 'discipline',
    tier: 'silver',
    icon: '∑',
    target: 10,
  },
  {
    id: 'math_all_seven',
    name: '七幕公理通晓者',
    titleReward: '阿克西姆执卷人',
    description: '完成阿克西姆城邦全部 7 幕微积分核心题型',
    category: 'discipline',
    tier: 'gold',
    icon: '♛',
    target: 7,
  },
  {
    id: 'cross_four_realms',
    name: '跨界渡海行者',
    titleReward: '四界博学者',
    description: '通关 4 个及以上不同学科的视觉交互小游戏或实感实验',
    category: 'discipline',
    tier: 'silver',
    icon: '🧭',
    target: 4,
  },
  {
    id: 'cross_all_eight',
    name: '九邦全科大师',
    titleReward: '万象通识宗师',
    description: '全部 8 个跨学科视觉交互小游戏通关',
    category: 'discipline',
    tier: 'legendary',
    icon: '👑',
    target: 8,
  },
  {
    id: 'continent_reunion',
    name: '群汐合陆',
    titleReward: '裂陆重聚者',
    description: '触发九邦重聚终章，驱散未知远境迷雾',
    category: 'discipline',
    tier: 'legendary',
    icon: '✦',
    target: 1,
  },

  // === 2. 实验规范 (Real-World Experimental SOPs) ===
  {
    id: 'chem_sop_zero_error',
    name: '零误差滴定手',
    titleReward: '精准分析化学家',
    description: '零违规完成化学酸碱滴定全流程 SOP（检漏/润洗/平视读数/终点验算）',
    category: 'lab',
    tier: 'gold',
    icon: '⚗',
    target: 1,
  },
  {
    id: 'bio_microscope_zero_crush',
    name: '显微稳手零压片',
    titleReward: '光学显微观测员',
    description: '零压碎玻片完成光学显微镜规范对光、高倍调焦与质壁分离实验',
    category: 'lab',
    tier: 'gold',
    icon: '🔬',
    target: 1,
  },
  {
    id: 'ark_truss_engineer',
    name: '方舟结构总师',
    titleReward: '静力桁架工程师',
    description: '在建筑桁架静力实验中以安全系数 ≥ 1.2 通过实车荷载测试',
    category: 'lab',
    tier: 'silver',
    icon: '△',
    target: 1,
  },
  {
    id: 'phys_blind_calc',
    name: '无辅助线神射手',
    titleReward: '抛体解析专家',
    description: '通过物理斜抛无辅助虚线盲算挑战或完成 3 秒传感积分实验',
    category: 'lab',
    tier: 'gold',
    icon: '🎯',
    target: 1,
  },
  {
    id: 'lab_report_exporter',
    name: '规范实验归档官',
    titleReward: '实验记录首席',
    description: '导出任意一份 A4 学科实证实验记录单',
    category: 'lab',
    tier: 'bronze',
    icon: '📋',
    target: 1,
  },

  // === 3. 备考与坚持 (Exam Goals, Streaks & Notifications) ===
  {
    id: 'exam_goal_first',
    name: '星轨立誓',
    titleReward: '自律备考者',
    description: '提交首个学科考试目标与考试时间',
    category: 'study',
    tier: 'bronze',
    icon: '📅',
    target: 1,
  },
  {
    id: 'exam_multi_subject',
    name: '多科统筹规划师',
    titleReward: '多线备考指挥官',
    description: '同时管理 2 门及以上不同学科的备考倒计时目标',
    category: 'study',
    tier: 'silver',
    icon: '🗓',
    target: 2,
  },
  {
    id: 'streak_3_days',
    name: '三日星火',
    titleReward: '恒心修习者',
    description: '连续 3 天完成学习计划打卡',
    category: 'study',
    tier: 'silver',
    icon: '🔥',
    target: 3,
  },
  {
    id: 'streak_7_days',
    name: '七日长明',
    titleReward: '星轨守夜人',
    description: '连续 7 天完成学习计划打卡',
    category: 'study',
    tier: 'gold',
    icon: '🌟',
    target: 7,
  },
  {
    id: 'ebbinghaus_cleaner',
    name: '红印清道夫',
    titleReward: '遗忘曲线驯服者',
    description: '在公理残页中巩固并清除 3 道及以上错题红印',
    category: 'study',
    tier: 'silver',
    icon: '🛡',
    target: 3,
  },
  {
    id: 'reminder_armed',
    name: '复习哨兵就位',
    titleReward: '准点赴约人',
    description: '开启学习提醒、发送演示系统通知或导出 .ics 日历提醒',
    category: 'study',
    tier: 'bronze',
    icon: '🔔',
    target: 1,
  },

  // === 4. 创作与分享 (Courseware, Game Forge & TeaHouse) ===
  {
    id: 'courseware_first',
    name: '课件翻译官',
    titleReward: '大白话解码师',
    description: '上传或解析首份多格式课件并生成「说人话」总结与费曼闪卡',
    category: 'creation',
    tier: 'bronze',
    icon: '📖',
    target: 1,
  },
  {
    id: 'game_forge_first',
    name: '万象造物学徒',
    titleReward: '知识游戏造物主',
    description: '在万象游戏工坊输出并试玩你的第一款学科学习游戏',
    category: 'creation',
    tier: 'silver',
    icon: '🎮',
    target: 1,
  },
  {
    id: 'game_forge_three',
    name: '游戏工坊宗师',
    titleReward: '规则熔炉大师',
    description: '在万象游戏工坊累计创作或迭代 3 款学科游戏',
    category: 'creation',
    tier: 'gold',
    icon: '⚡',
    target: 3,
  },
  {
    id: 'teahouse_sharer',
    name: '茶馆授业掌柜',
    titleReward: '弈理茶馆名士',
    description: '在弈理茶馆发布高分秘籍、视频或自制游戏分享给同学',
    category: 'creation',
    tier: 'bronze',
    icon: '🍵',
    target: 1,
  },
  {
    id: 'teahouse_collector',
    name: '秘籍藏书阁主',
    titleReward: '博采众长者',
    description: '在弈理茶馆收藏 3 篇及以上高分秘籍或讲解视频',
    category: 'creation',
    tier: 'bronze',
    icon: '⭐',
    target: 3,
  },
]

type UnlockListener = (badge: AchievementDef) => void
type ResetListener = () => void
const listeners = new Set<UnlockListener>()
const resetListeners = new Set<ResetListener>()

export function subscribeAchievementUnlocks(fn: UnlockListener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function subscribeAchievementReset(fn: ResetListener): () => void {
  resetListeners.add(fn)
  return () => {
    resetListeners.delete(fn)
  }
}

function emitUnlock(badge: AchievementDef): void {
  listeners.forEach((fn) => {
    try {
      fn(badge)
    } catch {
      // isolate listener errors
    }
  })
}

export function loadAchievementState(): AchievementState {
  if (typeof window === 'undefined') {
    return { records: {}, equippedTitleId: null, counters: {} }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { records: {}, equippedTitleId: null, counters: {} }
    const parsed = JSON.parse(raw) as Partial<AchievementState>
    return {
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      equippedTitleId: typeof parsed.equippedTitleId === 'string' ? parsed.equippedTitleId : null,
      counters: parsed.counters && typeof parsed.counters === 'object' ? parsed.counters : {},
    }
  } catch {
    return { records: {}, equippedTitleId: null, counters: {} }
  }
}

function saveAchievementState(state: AchievementState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage quota
  }
}

function applyProgress(
  state: AchievementState,
  id: string,
  progress: number,
): AchievementDef | null {
  const def = ACHIEVEMENT_CATALOG.find((a) => a.id === id)
  if (!def) return null
  const prev = state.records[id] || { progress: 0 }
  const nextProg = Math.max(prev.progress, Math.min(def.target, progress))
  const wasUnlocked = Boolean(prev.unlockedAt)
  const nowUnlocked = nextProg >= def.target

  state.records[id] = {
    progress: nextProg,
    unlockedAt:
      prev.unlockedAt ||
      (nowUnlocked
        ? new Date().toLocaleString('zh-CN', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })
        : undefined),
  }

  if (!wasUnlocked && nowUnlocked) {
    if (!state.equippedTitleId) {
      state.equippedTitleId = def.id
    }
    return def
  }
  return null
}

/**
 * Increment a named achievement counter or directly unlock/advance an achievement ID.
 */
export function recordAchievementEvent(
  eventId: string,
  deltaOrValue = 1,
  mode: 'increment' | 'set' = 'increment',
): AchievementDef[] {
  const state = loadAchievementState()
  const prevVal = state.counters[eventId] || 0
  const nextVal = mode === 'set' ? Math.max(prevVal, deltaOrValue) : prevVal + deltaOrValue
  state.counters[eventId] = nextVal

  const newlyUnlocked: AchievementDef[] = []
  const tryUnlock = (id: string, val: number) => {
    const u = applyProgress(state, id, val)
    if (u) newlyUnlocked.push(u)
  }

  // Direct id match
  tryUnlock(eventId, nextVal)

  // Derived multi-tier counters
  if (eventId === 'game_forge_created') {
    tryUnlock('game_forge_first', nextVal)
    tryUnlock('game_forge_three', nextVal)
  }
  if (eventId === 'teahouse_bookmarked') {
    tryUnlock('teahouse_collector', nextVal)
  }
  if (eventId === 'teahouse_posted') {
    tryUnlock('teahouse_sharer', nextVal)
  }
  if (eventId === 'courseware_summarized') {
    tryUnlock('courseware_first', nextVal)
  }
  if (eventId === 'exam_goals_count') {
    tryUnlock('exam_goal_first', nextVal)
    tryUnlock('exam_multi_subject', nextVal)
  }
  if (eventId === 'checkin_streak') {
    tryUnlock('streak_3_days', nextVal)
    tryUnlock('streak_7_days', nextVal)
  }

  saveAchievementState(state)
  newlyUnlocked.forEach(emitUnlock)
  return newlyUnlocked
}

export interface AchievementSnapshotInput {
  solvedProblems: number
  repairedMathActs: number
  clearedMistakes: number
  clearedCrossWorlds: number
  physicsLabCount: number
  continentUnified: boolean
  examGoalCount: number
  checkInStreak: number
  forgedGameCount: number
  bookmarkedPostsCount: number
}

/**
 * Synchronizes computed progress metrics from profile / local stores into achievements.
 * Pass `{ silent: true }` during initial onboarding/reset sync so historical backend stats
 * persist to the medal wall without spamming celebration toasts over onboarding or first map view.
 */
export function syncComputedAchievements(
  snap: AchievementSnapshotInput,
  options?: { silent?: boolean },
): AchievementDef[] {
  const state = loadAchievementState()
  const newlyUnlocked: AchievementDef[] = []
  const check = (id: string, val: number) => {
    const u = applyProgress(state, id, val)
    if (u) newlyUnlocked.push(u)
  }

  check('math_first_clear', snap.solvedProblems)
  check('math_ten_solved', snap.solvedProblems)
  check('math_all_seven', snap.repairedMathActs)
  check('cross_four_realms', snap.clearedCrossWorlds)
  check('cross_all_eight', snap.clearedCrossWorlds)
  if (snap.continentUnified) check('continent_reunion', 1)
  if (snap.physicsLabCount > 0) check('phys_blind_calc', 1)
  check('ebbinghaus_cleaner', snap.clearedMistakes)
  check('exam_goal_first', snap.examGoalCount)
  check('exam_multi_subject', snap.examGoalCount)
  check('streak_3_days', snap.checkInStreak)
  check('streak_7_days', snap.checkInStreak)
  check('game_forge_first', snap.forgedGameCount)
  check('game_forge_three', snap.forgedGameCount)
  check('teahouse_collector', snap.bookmarkedPostsCount)

  saveAchievementState(state)
  if (!options?.silent) {
    newlyUnlocked.forEach(emitUnlock)
  }
  return newlyUnlocked
}

export function equipAchievementTitle(achievementId: string | null): AchievementState {
  const state = loadAchievementState()
  if (achievementId === null) {
    state.equippedTitleId = null
  } else if (state.records[achievementId]?.unlockedAt) {
    state.equippedTitleId = achievementId
  }
  saveAchievementState(state)
  return state
}

export function getEquippedTitleMeta(state?: AchievementState): AchievementDef | null {
  const st = state || loadAchievementState()
  if (!st.equippedTitleId) return null
  if (!st.records[st.equippedTitleId]?.unlockedAt) return null
  return ACHIEVEMENT_CATALOG.find((a) => a.id === st.equippedTitleId) || null
}

export function getUnlockedAchievements(state?: AchievementState): Array<AchievementDef & { unlockedAt: string }> {
  const st = state || loadAchievementState()
  return ACHIEVEMENT_CATALOG.filter((a) => Boolean(st.records[a.id]?.unlockedAt)).map((a) => ({
    ...a,
    unlockedAt: st.records[a.id].unlockedAt!,
  }))
}

export function clearAchievementStore(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }
  resetListeners.forEach((fn) => {
    try {
      fn()
    } catch {
      // isolate listener errors
    }
  })
}
