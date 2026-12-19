import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  CheckCheck,
  Clock,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { WrongNotebookItem } from '../../types'
import { recordAchievementEvent } from '../../utils/achievementStore'
import { loadExamGoals } from '../../utils/examGoalStore'
import { gameSfx } from '../../utils/miniGameAudio'
import {
  buildActiveReminders,
  exportStudyRemindersIcs,
  getWebNotificationSupport,
  loadReminderSettings,
  markAllRemindersRead,
  markReminderRead,
  requestWebNotificationPermission,
  saveReminderSettings,
  scheduleNativeReminder,
  sendDemoSystemNotification,
  type ReminderSettings,
  type StudyReminderItem,
} from '../../utils/reminderStore'

interface Props {
  wrongNotebook: WrongNotebookItem[]
  onNavigateTarget: (target: 'mistakes' | 'plan' | 'map') => void
  onTriggerInAppBanner?: (title: string, body: string) => void
  onSettingsChanged?: () => void
  onClose: () => void
}

export function ReminderCenterModal({
  wrongNotebook,
  onNavigateTarget,
  onTriggerInAppBanner,
  onSettingsChanged,
  onClose,
}: Props) {
  const [settings, setSettings] = useState<ReminderSettings>(() => loadReminderSettings())
  const [notifSupport, setNotifSupport] = useState(() => getWebNotificationSupport())
  const [statusNote, setStatusNote] = useState<string | null>(null)

  const goals = loadExamGoals()
  const reminders = buildActiveReminders(goals, wrongNotebook, settings)

  const updateSettings = (patch: Partial<ReminderSettings>) => {
    const next = saveReminderSettings({ ...settings, ...patch })
    setSettings(next)
    if (next.enabled) {
      recordAchievementEvent('reminder_armed', 1, 'set')
      const [hh, mm] = next.dailyTime.split(':').map((n) => Number(n) || 0)
      const d = new Date()
      d.setHours(hh, mm, 0, 0)
      void scheduleNativeReminder({
        id: 6001,
        title: '数理棋局 · 每日学习提醒',
        body: '今日复习清单与遗忘临界红印等待巩固！',
        scheduleAt: d,
        repeatsDaily: true,
      })
    }
    onSettingsChanged?.()
  }

  const handleSendDemo = async () => {
    if (settings.soundEnabled) gameSfx.playStepClear()
    const title = '数理棋局 · 实时学习复习提醒'
    const body =
      reminders[0]?.title ||
      '你的今日必做复习清单已就绪，现在花 5 分钟完成打卡与红印巩固吧！'
    const res = await sendDemoSystemNotification(title, body)
    setNotifSupport(getWebNotificationSupport())
    setStatusNote(res.message)
    onTriggerInAppBanner?.(title, body)
    recordAchievementEvent('reminder_armed', 1, 'set')
    onSettingsChanged?.()
  }

  const handleExportIcs = () => {
    const filename = exportStudyRemindersIcs(goals, settings.dailyTime)
    gameSfx.playStepClear()
    recordAchievementEvent('reminder_armed', 1, 'set')
    setStatusNote(`✅ 已导出日历提醒文件：${filename}（含每日学习 + 考前 7/3/1 天提前 15 分钟闹钟，双击即可导入手机/电脑日历）`)
    onSettingsChanged?.()
  }

  const handleClickReminder = (item: StudyReminderItem) => {
    const next = markReminderRead(item.id)
    setSettings(next)
    onSettingsChanged?.()
    onClose()
    onNavigateTarget(item.actionTarget)
  }

  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[96] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg max-h-[90dvh] ui-surface rounded-t-[22px] md:rounded-[22px] flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <h2 className="text-sm font-bold ui-text-primary truncate">学习与复习提醒中心</h2>
              <p className="text-[10.5px] ui-text-muted truncate">
                每日定时 · 艾宾浩斯临界提醒 · 考前 7/3/1 天推送 · 日历闹钟
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭提醒中心"
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
          {/* Status Feedback */}
          {statusNote && (
            <div
              className="rounded-[11px] px-3 py-2 text-[11px] leading-relaxed font-medium"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              {statusNote}
            </div>
          )}

          {/* Active Reminders Inbox */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold ui-text-primary flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                当前待处理提醒（{reminders.length}）
              </span>
              {reminders.some((r) => r.unread) && (
                <button
                  type="button"
                  onClick={() => {
                    const next = markAllRemindersRead(reminders.map((r) => r.id))
                    setSettings(next)
                    onSettingsChanged?.()
                  }}
                  className="text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  全部已读
                </button>
              )}
            </div>

            {reminders.length === 0 ? (
              <div className="rounded-[12px] ui-elevated p-4 text-center text-[11px] ui-text-muted">
                {settings.enabled
                  ? '今日学习节奏非常稳健，暂无紧急遗忘或考前预警！'
                  : '学习提醒总开关已关闭，开启后将自动监测遗忘曲线与考试倒计时。'}
              </div>
            ) : (
              <div className="space-y-2">
                {reminders.map((item) => {
                  const accent =
                    item.severity === 'urgent'
                      ? 'var(--semantic-err)'
                      : item.severity === 'warn'
                        ? 'var(--semantic-warn)'
                        : 'var(--accent)'
                  return (
                    <div
                      key={item.id}
                      className="rounded-[12px] p-3 border space-y-1.5"
                      style={{
                        background: 'var(--bg-elevated)',
                        borderColor: item.unread ? accent : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold ui-text-primary flex items-center gap-1.5">
                          {item.unread && (
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accent }} />
                          )}
                          <span>{item.title}</span>
                        </div>
                        <span className="text-[10px] ui-text-muted shrink-0 tabular-nums">{item.timestamp}</span>
                      </div>
                      <p className="text-[11px] ui-text-secondary leading-relaxed">{item.body}</p>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleClickReminder(item)}
                          className="h-7 px-3 rounded-[8px] text-[11px] font-bold text-white cursor-pointer"
                          style={{ background: accent }}
                        >
                          {item.actionLabel} →
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Notification Schedule Preferences */}
          <div className="rounded-[14px] ui-elevated p-3.5 space-y-2.5 border border-[var(--border-subtle)]">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              提醒策略设置
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold ui-text-primary">每日固定学习提醒时间</div>
                <div className="text-[10.5px] ui-text-muted">到点若尚未打卡，将自动推送学习提醒</div>
              </div>
              <input
                type="time"
                value={settings.dailyTime}
                onChange={(e) => updateSettings({ dailyTime: e.target.value || '20:00' })}
                className="px-2.5 py-1 rounded-[8px] ui-input text-xs font-mono"
              />
            </div>

            {[
              {
                key: 'enabled' as const,
                label: '启用站内提醒横幅与小红点预警',
                sub: '实时汇总待复盘错题、每日目标与考前节点',
              },
              {
                key: 'ebbinghausAlerts' as const,
                label: '艾宾浩斯遗忘衰减预警（记忆度 < 60%）',
                sub: '红印残页即将滑落遗忘临界线时置顶提醒',
              },
              {
                key: 'examAlerts' as const,
                label: '考前 7 天 / 3 天 / 1 天自动提醒',
                sub: `已关联 ${goals.length} 门学科考试倒计时目标`,
              },
              {
                key: 'soundEnabled' as const,
                label: '伴随轻音提醒（Web Audio 提示音）',
                sub: '触发演示或紧急复习横幅时播报柔和音色',
              },
            ].map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => updateSettings({ [row.key]: !settings[row.key] })}
                className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-medium ui-text-primary">{row.label}</div>
                  <div className="text-[10.5px] ui-text-muted">{row.sub}</div>
                </div>
                <span
                  className="w-9 h-5 rounded-full p-0.5 flex items-center transition shrink-0"
                  style={{ background: settings[row.key] ? 'var(--accent)' : 'var(--border-strong)' }}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      settings[row.key] ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>

          {/* Browser System Notification + 1-Click .ics Calendar Export */}
          <div className="rounded-[14px] ui-elevated p-3.5 space-y-2.5 border border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold ui-text-primary flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                系统级通知与手机/电脑日历同步
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={
                  notifSupport.permission === 'granted'
                    ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                    : { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                }
              >
                {notifSupport.permission === 'granted'
                  ? '系统通知已开启'
                  : notifSupport.supported
                    ? '待授权'
                    : '应用内降级模式'}
              </span>
            </div>

            <div className="text-[11px] ui-text-secondary leading-relaxed flex items-start gap-1.5">
              {notifSupport.supported ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--semantic-warn)' }} />
              )}
              <span>{notifSupport.reason}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleSendDemo()}
                className="h-9 px-3 rounded-[10px] ui-btn-accent font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                立即发送 1 条演示系统通知
              </button>
              <button
                type="button"
                onClick={handleExportIcs}
                className="h-9 px-3 rounded-[10px] ui-surface-interactive font-bold text-xs ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                导出 .ics 日历提醒 (15分闹钟)
              </button>
            </div>

            {notifSupport.supported && notifSupport.permission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  await requestWebNotificationPermission()
                  setNotifSupport(getWebNotificationSupport())
                }}
                className="w-full h-8 rounded-[9px] border border-[var(--border-subtle)] text-[11px] font-semibold ui-text-secondary hover:ui-text-primary flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                预先授权浏览器桌面通知权限
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
