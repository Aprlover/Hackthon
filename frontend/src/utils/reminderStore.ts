/**
 * Study & Review Notification Center (Req 5 — 学习提醒与日历导出)
 * - In-app active reminder inbox (Ebbinghaus decay + 7/3/1-day pre-exam + daily study time)
 * - Browser Web Notifications API (auto-active on localhost / HTTPS with graceful LAN fallback)
 * - 1-click RFC 5545 `.ics` Calendar Export with 15-min VALARM triggers
 * - Abstract `scheduleNativeReminder()` adapter ready for future `@capacitor/local-notifications`
 */

import { Capacitor, registerPlugin } from '@capacitor/core'
import type { WrongNotebookItem } from '../types'
import { computeExamCountdown, getCheckInSummary, type ExamGoalItem } from './examGoalStore'
import { getMemoryRetention } from './studyExport'

interface LocalNotifyPluginInterface {
  checkPermission(): Promise<{ permission: NotificationPermission }>
  requestPermission(): Promise<{ permission: NotificationPermission }>
  notify(options: { title: string; body: string; id?: number }): Promise<{ delivered: boolean; permission?: string }>
}

const LocalNotifyNative = registerPlugin<LocalNotifyPluginInterface>('LocalNotify')
let _cachedNativeNotifPerm: NotificationPermission = 'default'

function isNativeAndroidPlatform(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

const STORAGE_KEY = 'axiom_v6_reminders'

export interface ReminderSettings {
  enabled: boolean
  dailyTime: string // HH:mm
  ebbinghausAlerts: boolean
  examAlerts: boolean
  soundEnabled: boolean
  readIds: string[]
  lastDailyFiredDate: string
}

export interface StudyReminderItem {
  id: string
  severity: 'urgent' | 'warn' | 'info'
  category: 'ebbinghaus' | 'exam' | 'daily' | 'system'
  title: string
  body: string
  actionLabel: string
  actionTarget: 'mistakes' | 'plan' | 'map'
  unread: boolean
  timestamp: string
}

const DEFAULT_SETTINGS: ReminderSettings = {
  enabled: true,
  dailyTime: '20:00',
  ebbinghausAlerts: true,
  examAlerts: true,
  soundEnabled: true,
  readIds: [],
  lastDailyFiredDate: '',
}

export function loadReminderSettings(): ReminderSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>
    return {
      enabled: parsed.enabled ?? DEFAULT_SETTINGS.enabled,
      dailyTime: typeof parsed.dailyTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.dailyTime)
        ? parsed.dailyTime
        : DEFAULT_SETTINGS.dailyTime,
      ebbinghausAlerts: parsed.ebbinghausAlerts ?? DEFAULT_SETTINGS.ebbinghausAlerts,
      examAlerts: parsed.examAlerts ?? DEFAULT_SETTINGS.examAlerts,
      soundEnabled: parsed.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds.slice(0, 60) : [],
      lastDailyFiredDate: typeof parsed.lastDailyFiredDate === 'string' ? parsed.lastDailyFiredDate : '',
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveReminderSettings(settings: ReminderSettings): ReminderSettings {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // ignore
    }
  }
  return settings
}

export function markReminderRead(id: string): ReminderSettings {
  const cur = loadReminderSettings()
  if (!cur.readIds.includes(id)) {
    return saveReminderSettings({ ...cur, readIds: [id, ...cur.readIds].slice(0, 60) })
  }
  return cur
}

export function markAllRemindersRead(ids: string[]): ReminderSettings {
  const cur = loadReminderSettings()
  const merged = Array.from(new Set([...ids, ...cur.readIds])).slice(0, 80)
  return saveReminderSettings({ ...cur, readIds: merged })
}

function toLocalTodayStr(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function buildActiveReminders(
  goals: ExamGoalItem[],
  wrongNotebook: WrongNotebookItem[],
  settings?: ReminderSettings,
): StudyReminderItem[] {
  const cfg = settings || loadReminderSettings()
  if (!cfg.enabled) return []
  const readSet = new Set(cfg.readIds)
  const list: StudyReminderItem[] = []
  const todayKey = toLocalTodayStr()

  // 1. Ebbinghaus memory decay (< 60%)
  if (cfg.ebbinghausAlerts) {
    const activeReds = wrongNotebook.filter((w) => w.redMark)
    const urgent = activeReds.filter((w, idx) => getMemoryRetention(w, idx).retentionPct < 60)
    if (urgent.length > 0) {
      const id = `ebb-${todayKey}-${urgent.length}`
      list.push({
        id,
        severity: 'urgent',
        category: 'ebbinghaus',
        title: `艾宾浩斯遗忘预警 · ${urgent.length} 道错题即将滑落`,
        body: '这些公理残页的记忆留存度已低于 60%，现在花 3 分钟重燃可延长 5 倍遗忘周期。',
        actionLabel: '去清红印',
        actionTarget: 'mistakes',
        unread: !readSet.has(id),
        timestamp: '实时监测',
      })
    }
  }

  // 2. 7 / 3 / 1-day pre-exam reminders
  if (cfg.examAlerts) {
    goals.forEach((g) => {
      const cd = computeExamCountdown(g.examDateTime)
      if (cd.isPast) return
      let tierTag: string | null = null
      let severity: 'urgent' | 'warn' | 'info' = 'info'
      if (cd.daysLeft <= 1) {
        tierTag = '考前 24 小时冲刺'
        severity = 'urgent'
      } else if (cd.daysLeft <= 3) {
        tierTag = '考前 3 天临界提醒'
        severity = 'urgent'
      } else if (cd.daysLeft <= 7) {
        tierTag = '考前 7 天冲刺提醒'
        severity = 'warn'
      }
      if (tierTag) {
        const id = `exam-${g.id}-${cd.daysLeft <= 1 ? '1d' : cd.daysLeft <= 3 ? '3d' : '7d'}-${todayKey}`
        list.push({
          id,
          severity,
          category: 'exam',
          title: `${tierTag} · ${g.subject}《${g.examName}》`,
          body: `距离考试仅剩 ${cd.daysLeft} 天 ${cd.hoursLeft} 小时（目标：${g.targetScore}）。${cd.phaseTip}`,
          actionLabel: '看冲刺清单',
          actionTarget: 'plan',
          unread: !readSet.has(id),
          timestamp: `剩 ${cd.daysLeft} 天`,
        })
      }
    })
  }

  // 3. Daily fixed study time check-in reminder
  const checkIn = getCheckInSummary()
  if (!checkIn.checkedToday) {
    const [hh, mm] = cfg.dailyTime.split(':').map((n) => Number(n) || 0)
    const now = new Date()
    const pastTargetTime = now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm)
    const id = `daily-${todayKey}-${pastTargetTime ? 'due' : 'plan'}`
    list.push({
      id,
      severity: pastTargetTime ? 'warn' : 'info',
      category: 'daily',
      title: pastTargetTime
        ? `今日 ${cfg.dailyTime} 学习打卡时间已到`
        : `今日预约学习时间：${cfg.dailyTime}`,
      body:
        checkIn.currentStreak > 0
          ? `你已连续学习打卡 ${checkIn.currentStreak} 天，完成今日复习清单即可延续连胜星火！`
          : '完成今日必做复习清单并打卡，开启你的星轨复习连胜记录。',
      actionLabel: '去打卡复习',
      actionTarget: 'plan',
      unread: !readSet.has(id),
      timestamp: cfg.dailyTime,
    })
  }

  return list
}

// ===== Browser Web Notifications API + Non-HTTPS LAN Graceful Fallback =====

export interface WebNotificationSupport {
  supported: boolean
  secureContext: boolean
  permission: NotificationPermission | 'unsupported'
  reason: string
}

export function getWebNotificationSupport(): WebNotificationSupport {
  if (typeof window === 'undefined') {
    return { supported: false, secureContext: false, permission: 'unsupported', reason: '非浏览器环境' }
  }
  if (isNativeAndroidPlatform()) {
    const perm = _cachedNativeNotifPerm
    return {
      supported: true,
      secureContext: true,
      permission: perm,
      reason:
        perm === 'granted'
          ? 'Android 系统通知已授权，将在手机顶部弹出高优先级系统横幅提醒。'
          : perm === 'denied'
            ? '系统通知权限被关闭，请在手机「设置 → 应用 → 知汐 → 通知」中开启，或使用 .ics 日历闹钟。'
            : '点击下方按钮授权 Android 系统通知，即可触发手机顶部系统弹窗提醒。',
    }
  }
  const secureContext = Boolean(
    window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1',
  )
  if (!('Notification' in window)) {
    return {
      supported: false,
      secureContext,
      permission: 'unsupported',
      reason: '当前浏览器不支持系统桌面通知，已自动启用应用内横幅提醒与 .ics 日历闹钟。',
    }
  }
  if (!secureContext) {
    return {
      supported: false,
      secureContext: false,
      permission: Notification.permission,
      reason: '当前处于非 HTTPS 局域网地址，浏览器安全策略限制系统弹窗；可改用 localhost / HTTPS，或直接使用应用内横幅与 .ics 日历提醒。',
    }
  }
  const perm = Notification.permission
  return {
    supported: true,
    secureContext: true,
    permission: perm,
    reason:
      perm === 'granted'
        ? '浏览器系统通知已授权，可在学习时间与考前触发系统级提醒。'
        : perm === 'denied'
          ? '系统通知权限被浏览器拒绝，请在地址栏左侧重新允许，或使用应用内横幅与 .ics 日历。'
          : '点击下方按钮授权浏览器系统通知，即可立即体验桌面/系统级学习提醒。',
  }
}

export async function requestWebNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (isNativeAndroidPlatform()) {
    try {
      const res = await LocalNotifyNative.requestPermission()
      _cachedNativeNotifPerm = res?.permission || 'denied'
      return _cachedNativeNotifPerm
    } catch {
      _cachedNativeNotifPerm = 'denied'
      return 'denied'
    }
  }
  const sup = getWebNotificationSupport()
  if (!sup.supported) return sup.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export async function sendDemoSystemNotification(
  title = '知汐 · 学习复习提醒',
  body = '你的「今日必做复习清单」已就绪，现在花 5 分钟重燃临界错题与实验要点吧！',
): Promise<{ deliveredNative: boolean; message: string }> {
  if (isNativeAndroidPlatform()) {
    try {
      const checked = await LocalNotifyNative.checkPermission()
      let perm: NotificationPermission = checked?.permission || 'default'
      if (perm !== 'granted') {
        const req = await LocalNotifyNative.requestPermission()
        perm = req?.permission || 'denied'
      }
      _cachedNativeNotifPerm = perm
      if (perm !== 'granted') {
        return {
          deliveredNative: false,
          message: '未获得系统通知权限，请在系统设置中允许「知汐」发送通知（已同时触发应用内横幅）。',
        }
      }
      const sent = await LocalNotifyNative.notify({ title, body })
      if (sent?.delivered) {
        return {
          deliveredNative: true,
          message: '✅ 已发送 Android 系统弹窗通知！请留意手机顶部横幅与通知栏。',
        }
      }
    } catch {
      // Fall through to in-app banner fallback
    }
    return {
      deliveredNative: false,
      message: '系统通知通道暂不可用，已降级为应用内提醒横幅 + 提示音。',
    }
  }

  const sup = getWebNotificationSupport()
  if (!sup.supported) {
    return {
      deliveredNative: false,
      message: `已触发应用内演示提醒（${sup.reason}）`,
    }
  }

  let perm: NotificationPermission | 'unsupported' = Notification.permission
  if (perm === 'default') {
    perm = await requestWebNotificationPermission()
  }
  if (perm !== 'granted') {
    return {
      deliveredNative: false,
      message: '未获得浏览器系统通知授权，已自动降级为应用内提醒横幅 + 提示音。',
    }
  }

  try {
    new Notification(title, {
      body,
      tag: 'axiom-study-reminder-demo',
    })
    return {
      deliveredNative: true,
      message: '✅ 已成功发送 1 条浏览器系统通知！请留意系统通知中心弹窗。',
    }
  } catch {
    return {
      deliveredNative: false,
      message: '当前 WebView 不支持直接构造 Notification，已降级为应用内提醒横幅。',
    }
  }
}

// ===== Abstract Native Adapter Ready for Future @capacitor/local-notifications =====

export interface NativeReminderPayload {
  id: number
  title: string
  body: string
  scheduleAt: Date
  repeatsDaily?: boolean
}

/**
 * Clean native bridge adapter: no-ops gracefully on Web, ready to wire directly to
 * `@capacitor/local-notifications` once APK packaging resumes (Req 8).
 */
export async function scheduleNativeReminder(payload: NativeReminderPayload): Promise<boolean> {
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean
      Plugins?: {
        LocalNotifications?: {
          schedule?: (opts: unknown) => Promise<unknown>
        }
      }
    }
  }).Capacitor

  if (!cap?.isNativePlatform?.() || !cap.Plugins?.LocalNotifications?.schedule) {
    return false
  }
  try {
    await cap.Plugins.LocalNotifications.schedule({
      notifications: [
        {
          id: payload.id,
          title: payload.title,
          body: payload.body,
          schedule: payload.repeatsDaily
            ? {
                on: {
                  hour: payload.scheduleAt.getHours(),
                  minute: payload.scheduleAt.getMinutes(),
                },
                repeats: true,
              }
            : { at: payload.scheduleAt },
        },
      ],
    })
    return true
  } catch {
    return false
  }
}

// ===== 1-Click RFC 5545 .ics Calendar Export with 15-min VALARM =====

function formatIcsLocalDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
}

function escapeIcsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

export function buildStudyRemindersIcsContent(goals: ExamGoalItem[], dailyTime: string): string {
  const nowStamp = formatIcsLocalDateTime(new Date())
  const [hh, mm] = dailyTime.split(':').map((n) => Number(n) || 0)
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AxiomVerse//StudyReminder//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]

  // 1. Daily Recurring Study Review Event (with 15-min VALARM)
  const dailyStart = new Date()
  dailyStart.setHours(hh, mm, 0, 0)
  const dailyEnd = new Date(dailyStart.getTime() + 30 * 60 * 1000)
  lines.push(
    'BEGIN:VEVENT',
    `UID:axiom-daily-study-${dailyTime.replace(':', '')}@axiomverse`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatIcsLocalDateTime(dailyStart)}`,
    `DTEND:${formatIcsLocalDateTime(dailyEnd)}`,
    'RRULE:FREQ=DAILY;COUNT=30',
    `SUMMARY:${escapeIcsText('知汐 · 每日定时学习与艾宾浩斯复盘')}`,
    `DESCRIPTION:${escapeIcsText('打开知汐完成今日必做复习清单、清空遗忘临界红印并打卡延续连胜！')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText('15分钟后开始今日知汐复习计划')}`,
    'END:VALARM',
    'END:VEVENT',
  )

  // 2. Exam Day + 7d / 3d / 1d Prep Reminders for each Exam Goal
  goals.forEach((g) => {
    const examMs = Date.parse(g.examDateTime)
    if (Number.isNaN(examMs)) return
    const examDate = new Date(examMs)
    const examEnd = new Date(examMs + 120 * 60 * 1000)

    lines.push(
      'BEGIN:VEVENT',
      `UID:axiom-exam-${g.id}@axiomverse`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${formatIcsLocalDateTime(examDate)}`,
      `DTEND:${formatIcsLocalDateTime(examEnd)}`,
      `SUMMARY:${escapeIcsText(`[考试] ${g.subject} · ${g.examName}`)}`,
      `DESCRIPTION:${escapeIcsText(`目标成绩：${g.targetScore}｜薄弱考点：${g.weakPoints.join('、') || '综合巩固'}`)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${g.subject}《${g.examName}》即将开始，深呼吸沉着应考！`)}`,
      'END:VALARM',
      'END:VEVENT',
    )

    ;[7, 3, 1].forEach((daysBefore) => {
      const remStart = new Date(examMs - daysBefore * 86400000)
      remStart.setHours(hh, mm, 0, 0)
      if (remStart.getTime() < Date.now() - 86400000) return
      const remEnd = new Date(remStart.getTime() + 45 * 60 * 1000)
      lines.push(
        'BEGIN:VEVENT',
        `UID:axiom-prep-${g.id}-${daysBefore}d@axiomverse`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsLocalDateTime(remStart)}`,
        `DTEND:${formatIcsLocalDateTime(remEnd)}`,
        `SUMMARY:${escapeIcsText(`[考前${daysBefore}天复习] ${g.subject} · ${g.examName}`)}`,
        `DESCRIPTION:${escapeIcsText(`距离「${g.examName}」还有 ${daysBefore} 天，请打开知汐完成红印错题与实验规范冲刺复盘。`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT15M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`考前 ${daysBefore} 天专项复习提醒（提前15分钟）`)}`,
        'END:VALARM',
        'END:VEVENT',
      )
    })
  })

  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function exportStudyRemindersIcs(goals: ExamGoalItem[], dailyTime: string): string {
  const ics = buildStudyRemindersIcsContent(goals, dailyTime)
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `知汐-学习与备考提醒-${stamp}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return a.download
}

/**
 * Checks whether the user's daily fixed study time has arrived today without a check-in yet.
 * Fires at most once per local calendar day (`lastDailyFiredDate`), returning the banner payload
 * and firing a silent native browser notification if already granted.
 */
export function checkDueDailyStudyReminder(): { title: string; body: string; soundEnabled: boolean } | null {
  const cfg = loadReminderSettings()
  if (!cfg.enabled) return null
  const today = toLocalTodayStr()
  if (cfg.lastDailyFiredDate === today) return null
  const checkIn = getCheckInSummary()
  if (checkIn.checkedToday) return null

  const [hh, mm] = cfg.dailyTime.split(':').map((n) => Number(n) || 0)
  const now = new Date()
  const isDue = now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm)
  if (!isDue) return null

  saveReminderSettings({ ...cfg, lastDailyFiredDate: today })
  const title = `每日 ${cfg.dailyTime} 学习复习时间到！`
  const body =
    checkIn.currentStreak > 0
      ? `你已连续坚持 ${checkIn.currentStreak} 天，快打开「备考计划」完成今日必做清单延续连胜！`
      : '快打开「备考计划」完成今日必做复习清单与打卡，建立你的复习节奏！'

  if (isNativeAndroidPlatform()) {
    void LocalNotifyNative.notify({ title, body }).catch(() => undefined)
  } else if (getWebNotificationSupport().permission === 'granted') {
    try {
      new Notification(title, { body, tag: `axiom-daily-${today}` })
    } catch {
      // ignore WebView constructor restrictions
    }
  }
  return { title, body, soundEnabled: cfg.soundEnabled }
}

export function clearReminderStore(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
