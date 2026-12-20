import { useCallback, useEffect, useRef, useState } from 'react'
import { lessons } from '../utils/mastery'
import { api } from '../api'
import type { AssignmentInbox, AssignmentStats } from '../types'
import { formatHumanMathText } from '../utils/mathFormat'

export function QuestionStats({ code, teacherKey }: { code: string; teacherKey: string }) {
  const [data, setData] = useState<AssignmentStats>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    api.taskStats(code, teacherKey).then((result) => {
      if (active) setData(result)
    }).catch((e) => {
      if (active) setError(e.message || '统计暂不可用')
    })
    return () => { active = false }
  }, [code, teacherKey, revision])
  return (
    <div className="rounded-xl p-3 space-y-2 ui-surface-interactive text-xs">
      <div className="flex justify-between gap-2">
        <strong>逐题错误率</strong>
        <button type="button" onClick={() => setRevision(v => v + 1)} style={{ color: 'var(--accent)' }}>刷新统计</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!error && !data && <p>正在读取答题记录…</p>}
      {data && <>
        <p>共 {data.total} 人 · 已开局 {data.started} · 全部答对 {data.completed}</p>
        <p className="ui-text-muted leading-relaxed">包含收件人和持口令加入者。每题按首次答错人数 ÷ 已答人数计算，未答不计入，订正保留首次结果。</p>
        {data.questions.map(q => (
          <div key={q.number} className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--accent-soft)' }}>
            <div className="flex gap-2 justify-between">
              <span className="break-words min-w-0 leading-relaxed">{q.number}. {formatHumanMathText(q.stem)}</span>
              <strong className="shrink-0" style={{ color: q.wrong ? 'var(--semantic-err)' : 'var(--accent)' }}>
                {q.errorRate === null ? '暂无作答' : Number((100 * q.errorRate).toFixed(1)) + '%'}
              </strong>
            </div>
            <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--accent-soft)' }}>
              <div className="h-full" style={{ width: (q.errorRate ?? 0) * 100 + '%', background: 'var(--semantic-err)' }} />
            </div>
            <p className="ui-text-secondary">首错 {q.wrong}/{q.answered} · 未答 {q.unanswered} · 已订正 {q.corrected}</p>
            {(() => {
              const lessonTip = lessons[q.problemType as keyof typeof lessons]?.[1] ?? '请结合板书拆解关键步骤。'
              return (
                <div className="rounded-lg p-2 leading-relaxed ui-text-secondary" style={{ background: 'var(--accent-soft)' }}>
                  <strong className="ui-text-primary">讲评建议 · 须核验</strong>
                  <p>{!q.answered ? '尚无作答，先确认收件与题意理解。'
                    : q.wrong > q.corrected
                      ? '仍有 ' + (q.wrong - q.corrected) + ' 人未订正。' + lessonTip + '请学生独立完成一道变式。'
                      : q.wrong ? '首错均已订正，换一道同类题检查迁移。' + lessonTip
                        : '已作答者首答均正确，可邀请学生说明推理过程。'}
                    {q.answered > 0 && q.unanswered > 0 && ' 未答者单独跟进。'}</p>
                </div>
              )
            })()}
          </div>
        ))}
      </>}
    </div>
  )
}

export function useAssignmentInbox(open: boolean) {
  const [data, setData] = useState<AssignmentInbox>({ classes: [], tasks: [] })
  const [error, setError] = useState('')
  const renewed = useRef(false)
  const pending = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    if (document.hidden) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const timeout = window.setTimeout(() => controller.abort('timeout'), 12000)
    try {
      const result = await api.studentInbox(controller.signal, !renewed.current)
      if (controller === pending.current) {
        renewed.current = true
        setData(result)
        setError('')
      }
    } catch (e) {
      if (controller === pending.current) setError(e instanceof Error ? e.message : '收件箱同步失败，请重试')
    } finally {
      clearTimeout(timeout)
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, 15000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      pending.current?.abort()
      pending.current = null
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [open, refresh])
  return { data, error, refresh, unread: data.tasks.filter(t => !t.started).length }
}

export function StudentInbox({ inbox, onStart, busy }: {
  inbox: ReturnType<typeof useAssignmentInbox>
  onStart: (code: string) => void
  busy: boolean
}) {
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const change = async (id: string, leave: boolean) => {
    setSaving(true)
    setMessage('')
    try {
      if (leave) await api.leaveClass(id)
      else await api.enroll(id)
      setCode('')
      await inbox.refresh()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '操作失败，请重试')
    } finally {
      setSaving(false)
    }
  }
  return <div className="border-t border-white/15 pt-3 space-y-2 text-xs">
    <div className="flex items-center justify-between">
      <strong>班级作业 · {inbox.unread} 份新作业</strong>
      <button type="button" className="ui-text-secondary p-1" onClick={inbox.refresh}>刷新</button>
    </div>
    <p className="ui-text-muted leading-relaxed">首次输入班级码，今后自动收取作业。请使用同一设备和浏览器，清除会话后需重新加入。</p>
    <div className="flex gap-2">
      <input className="flex-1 min-w-0 ui-input px-3 h-10 rounded-lg text-base" placeholder="输入 8 位班级码"
        inputMode="numeric" maxLength={8} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
      <button type="button" disabled={saving || code.length !== 8} className="px-4 order-cta rounded-lg disabled:opacity-50"
        onClick={() => void change(code, false)}>加入班级</button>
    </div>
    {(message || inbox.error) && <p role="alert" className="text-amber-300 break-words">{message || inbox.error}</p>}
    {inbox.data.classes.map(c => <div key={c.classCode} className="flex items-center justify-between gap-1">
      <span className="truncate">{c.name} · {c.classCode}</span>
      <button type="button" className="ui-text-muted p-1 shrink-0" disabled={saving}
        onClick={() => void change(c.classCode, true)}>退出班级</button>
    </div>)}
    {!!inbox.data.classes.length && !inbox.data.tasks.length && <p className="ui-text-muted">暂未收到作业</p>}
    {inbox.data.tasks.map(t => <button type="button" key={t.taskCode} disabled={busy}
      onClick={() => onStart(t.taskCode)} className="w-full text-left rounded-xl p-3 bg-white/5 space-y-1">
      <span className="flex items-center gap-2 justify-between">
        <strong className="break-words min-w-0">{t.title}</strong>
        <span className="shrink-0 text-cyan-300">{!t.started ? '新作业' : t.solved === t.count ? '已完成' : '重新挑战'} →</span>
      </span>
      <span className="block ui-text-secondary">{t.className} · 已答对 {t.solved}/{t.count} 题</span>
      {t.teacherNote && <span className="block ui-text-muted break-words">{t.teacherNote}</span>}
    </button>)}
  </div>
}
