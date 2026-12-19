/**
 * Multi-Subject Exam Goals, 3-Phase Prep Strategy, Check-in Streaks,
 * and Dynamic "Today's Must-Do Review Queue" (Req 3 — 多学科备考与复习引擎).
 */

import { AXIOMVERSE_DOMAINS } from '../data/axiomverseDomains'
import type { ProblemType, WrongNotebookItem } from '../types'
import { getMemoryRetention } from './studyExport'
import {
  loadArchivedNotes,
  loadCrossSubjectLabs,
  loadStudyPlan,
  type ArchivedNoteRecord,
  type CrossSubjectLabRecord,
  type MiniGameWorldId,
} from './v5LearningStore'

const KEY_EXAM_GOALS = 'axiom_v6_exam_goals'
const KEY_CHECKIN = 'axiom_v6_checkin'

export interface ExamGoalItem {
  id: string
  worldId: string // 'axiom' | 'entropy' | ... | 'custom'
  subject: string
  examName: string
  examDateTime: string // YYYY-MM-DDTHH:mm
  targetScore: string
  dailyMinutes: number
  weakPoints: string[]
  createdAt: string
}

export interface ExamCountdownInfo {
  daysLeft: number
  hoursLeft: number
  totalMsLeft: number
  isPast: boolean
  phase: 'foundation' | 'breakthrough' | 'sprint'
  phaseLabel: string
  phaseColor: string
  phaseTip: string
}

export interface CheckInState {
  dates: string[] // YYYY-MM-DD sorted descending
}

export interface TodayMustDoItem {
  id: string
  priority: 'urgent' | 'high' | 'normal'
  badge: string
  title: string
  subtitle: string
  actionLabel: string
  actionKind: 'ebbinghaus_battle' | 'discipline_arcade' | 'courseware_review' | 'math_chapter'
  worldId?: string
  topic?: ProblemType
  noteId?: string
}

function toLocalDateStr(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function defaultFutureDateTime(daysAhead = 14): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000)
  return `${toLocalDateStr(d)}T09:00`
}

export function loadExamGoals(): ExamGoalItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY_EXAM_GOALS)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed as ExamGoalItem[]
    }
  } catch {
    // fall through to migration
  }
  // Seamless migration from legacy StudyPlanConfig
  const legacy = loadStudyPlan()
  const migrated: ExamGoalItem = {
    id: 'goal-default-math',
    worldId: 'axiom',
    subject: '数学',
    examName: legacy.examName || '高等数学期中 / 期末测验',
    examDateTime: `${legacy.examDate || toLocalDateStr(new Date(Date.now() + 14 * 86400000))}T09:00`,
    targetScore: '90+ / A',
    dailyMinutes: Math.max(20, (legacy.dailyGoal || 5) * 6),
    weakPoints: ['链式求导', '定积分与极值'],
    createdAt: new Date().toLocaleDateString('zh-CN'),
  }
  saveExamGoals([migrated])
  return [migrated]
}

export function saveExamGoals(goals: ExamGoalItem[]): ExamGoalItem[] {
  const sorted = [...goals].sort((a, b) => {
    const ta = Date.parse(a.examDateTime) || Number.MAX_SAFE_INTEGER
    const tb = Date.parse(b.examDateTime) || Number.MAX_SAFE_INTEGER
    return ta - tb
  })
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(KEY_EXAM_GOALS, JSON.stringify(sorted))
    } catch {
      // ignore
    }
  }
  return sorted
}

export function addExamGoal(
  input: Omit<ExamGoalItem, 'id' | 'createdAt'>,
): ExamGoalItem[] {
  const existing = loadExamGoals()
  const next: ExamGoalItem = {
    ...input,
    id: `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    examDateTime: input.examDateTime || defaultFutureDateTime(14),
    createdAt: new Date().toLocaleDateString('zh-CN'),
  }
  return saveExamGoals([...existing, next])
}

export function updateExamGoal(id: string, patch: Partial<ExamGoalItem>): ExamGoalItem[] {
  const next = loadExamGoals().map((g) => (g.id === id ? { ...g, ...patch } : g))
  return saveExamGoals(next)
}

export function deleteExamGoal(id: string): ExamGoalItem[] {
  const next = loadExamGoals().filter((g) => g.id !== id)
  return saveExamGoals(next)
}

export function computeExamCountdown(examDateTime: string, nowMs = Date.now()): ExamCountdownInfo {
  const parsed = Date.parse(examDateTime)
  const targetMs = Number.isNaN(parsed) ? nowMs + 14 * 86400000 : parsed
  const diff = targetMs - nowMs
  const isPast = diff <= 0
  const clamped = Math.max(0, diff)
  const daysLeft = Math.floor(clamped / (1000 * 60 * 60 * 24))
  const hoursLeft = Math.floor((clamped % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))

  if (daysLeft <= 7) {
    return {
      daysLeft,
      hoursLeft,
      totalMsLeft: clamped,
      isPast,
      phase: 'sprint',
      phaseLabel: '考前冲刺期',
      phaseColor: '#f43f5e',
      phaseTip: '主攻红印错题清零 + 限时模拟 + 实验关键易错点速览，不再盲目刷偏题',
    }
  }
  if (daysLeft <= 21) {
    return {
      daysLeft,
      hoursLeft,
      totalMsLeft: clamped,
      isPast,
      phase: 'breakthrough',
      phaseLabel: '专项突破期',
      phaseColor: '#f59e0b',
      phaseTip: '按薄弱考点集中突破，结合实操小游戏与课件大白话总结打通易错环节',
    }
  }
  return {
    daysLeft,
    hoursLeft,
    totalMsLeft: clamped,
    isPast,
    phase: 'foundation',
    phaseLabel: '基础筑基期',
    phaseColor: '#0fb5c8',
    phaseTip: '稳步推进教材章节与实验规范操作，建立个人课件知识库与错题星轨',
  }
}

export function getNearestUpcomingExam(goals?: ExamGoalItem[]): { goal: ExamGoalItem; info: ExamCountdownInfo } | null {
  const list = goals || loadExamGoals()
  if (list.length === 0) return null
  const now = Date.now()
  const upcoming = list
    .map((goal) => ({ goal, info: computeExamCountdown(goal.examDateTime, now) }))
    .filter((item) => !item.info.isPast)
    .sort((a, b) => a.info.totalMsLeft - b.info.totalMsLeft)
  if (upcoming.length > 0) return upcoming[0]
  return { goal: list[0], info: computeExamCountdown(list[0].examDateTime, now) }
}

// ===== Daily Study Check-in Streak =====

export function loadCheckInState(): CheckInState {
  if (typeof window === 'undefined') return { dates: [] }
  try {
    const raw = window.localStorage.getItem(KEY_CHECKIN)
    if (!raw) return { dates: [] }
    const parsed = JSON.parse(raw) as Partial<CheckInState>
    return { dates: Array.isArray(parsed.dates) ? parsed.dates : [] }
  } catch {
    return { dates: [] }
  }
}

export function getCheckInSummary(): { checkedToday: boolean; currentStreak: number; totalDays: number } {
  const { dates } = loadCheckInState()
  const set = new Set(dates)
  const today = toLocalDateStr()
  const checkedToday = set.has(today)

  let streak = 0
  const cursor = new Date()
  if (!checkedToday) {
    // Allow streak to reflect consecutive days up to yesterday
    cursor.setDate(cursor.getDate() - 1)
  }
  while (set.has(toLocalDateStr(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return { checkedToday, currentStreak: streak, totalDays: set.size }
}

export function performDailyCheckIn(): { checkedToday: boolean; currentStreak: number; totalDays: number; isNewToday: boolean } {
  const state = loadCheckInState()
  const today = toLocalDateStr()
  const isNewToday = !state.dates.includes(today)
  if (isNewToday) {
    const nextDates = Array.from(new Set([today, ...state.dates])).slice(0, 120)
    try {
      window.localStorage.setItem(KEY_CHECKIN, JSON.stringify({ dates: nextDates }))
    } catch {
      // ignore
    }
  }
  return { ...getCheckInSummary(), isNewToday }
}

// ===== Dynamic "Today's Must-Do Review Queue" =====

export function buildTodayMustDoQueue(
  goals: ExamGoalItem[],
  wrongNotebook: WrongNotebookItem[],
  crossLabs?: CrossSubjectLabRecord[],
  archivedNotes?: ArchivedNoteRecord[],
): TodayMustDoItem[] {
  const items: TodayMustDoItem[] = []
  const labs = crossLabs ?? loadCrossSubjectLabs()
  const notes = archivedNotes ?? loadArchivedNotes()
  const clearedWorlds = new Set(labs.map((c) => c.worldId))

  // 1. Ebbinghaus Urgent Red Marks (retention < 60%)
  const activeReds = wrongNotebook.filter((w) => w.redMark)
  const urgentReds = activeReds.filter((w, idx) => getMemoryRetention(w, idx).retentionPct < 60)
  if (urgentReds.length > 0) {
    const firstTopic = urgentReds[0].problemType
    items.push({
      id: 'mustdo-ebbinghaus',
      priority: 'urgent',
      badge: `遗忘临界 · ${urgentReds.length} 题`,
      title: `重燃 ${urgentReds.length} 道记忆度低于 60% 的高数红印残页`,
      subtitle: '艾宾浩斯遗忘曲线已亮红灯，立即完成 3 分钟定向棋局巩固',
      actionLabel: '立即重燃',
      actionKind: 'ebbinghaus_battle',
      topic: firstTopic,
    })
  }

  // 2. Incomplete Discipline Labs / Games linked to Student's Exam Goals
  const miniGameWorlds = new Set<MiniGameWorldId>([
    'entropy',
    'elementia',
    'cybermatrix',
    'babel',
    'chronos',
    'eden',
    'terra',
    'ark',
  ])

  for (const g of goals.slice(0, 3)) {
    const cd = computeExamCountdown(g.examDateTime)
    if (g.worldId !== 'axiom' && miniGameWorlds.has(g.worldId as MiniGameWorldId) && !clearedWorlds.has(g.worldId as MiniGameWorldId)) {
      const dom = AXIOMVERSE_DOMAINS.find((d) => d.worldId === g.worldId)
      items.push({
        id: `mustdo-lab-${g.id}`,
        priority: cd.phase === 'sprint' ? 'urgent' : 'high',
        badge: `${g.subject} · 距考 ${cd.daysLeft} 天`,
        title: `完成「${g.subject}」实操实验 / 交互小游戏演练`,
        subtitle: `关联目标「${g.examName}」· ${dom?.coreGameplay || '用动手实验固化考点'}`,
        actionLabel: '进入实验',
        actionKind: 'discipline_arcade',
        worldId: g.worldId,
      })
    } else if (g.worldId === 'axiom' && urgentReds.length === 0) {
      items.push({
        id: `mustdo-math-${g.id}`,
        priority: cd.phase === 'sprint' ? 'urgent' : 'high',
        badge: `数学 · ${cd.phaseLabel}`,
        title: `推进「${g.examName}」每日微积分专项巩固`,
        subtitle: g.weakPoints.length > 0 ? `重点突破：${g.weakPoints.join('、')}` : `建议今日专注 ${g.dailyMinutes} 分钟`,
        actionLabel: '开局巩固',
        actionKind: 'math_chapter',
        topic: 'derivative',
      })
    }
  }

  // 3. Recently Archived Courseware / Notes for Feynman Review
  if (notes.length > 0) {
    const latest = notes[0]
    items.push({
      id: `mustdo-note-${latest.id}`,
      priority: 'normal',
      badge: '课件速复盘',
      title: `费曼复盘已归档课件：${latest.title.slice(0, 22)}`,
      subtitle: `${latest.keyPoints.length} 条大白话核心要点 · 建议睡前用 2 分钟快刷闪卡`,
      actionLabel: '查看要点',
      actionKind: 'courseware_review',
      noteId: latest.id,
    })
  }

  return items.slice(0, 5)
}

export function clearExamGoalStore(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY_EXAM_GOALS)
    window.localStorage.removeItem(KEY_CHECKIN)
  } catch {
    // ignore
  }
}
