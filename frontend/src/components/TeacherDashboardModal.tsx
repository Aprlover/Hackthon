import {
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  GraduationCap,
  KeyRound,
  Link2,
  Plus,
  ShieldCheck,
  Sparkles,
  Video,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import type {
  BattleMode,
  MicroLectureItem,
  ProblemType,
  TeacherAnalytics,
  TeacherTaskCode,
  VerifyQueueItem,
} from '../types'
import { formatHumanMathText, sympyToHumanLatex } from '../utils/mathFormat'
import { MathLatex } from './MathLatex'
import { MicroLecturePlayer } from './MicroLecturePlayer'

interface Props {
  onClose: () => void
  onVerifyUpdated?: () => void
}

type TeacherTab = 'analytics' | 'tasks' | 'verify' | 'lectures'

const PROBLEM_TYPES: { id: ProblemType; label: string }[] = [
  { id: 'derivative', label: '一阶求导' },
  { id: 'higher_derivative', label: '高阶导数' },
  { id: 'extrema', label: '单调与极值' },
  { id: 'inflection', label: '凹凸与拐点' },
  { id: 'definite_integral', label: '定积分' },
  { id: 'indefinite_integral', label: '不定积分' },
  { id: 'limit', label: '极限计算' },
]

const QUICK_COMMENTS = [
  '已核验 SymPy 结论准确，复合求导外层求导后切勿漏乘内层导数。',
  '驻点只是候选极值点，请务必检验二阶导数符号或一阶导左右变号。',
  '定积分代入上下限时注意 F(b)-F(a) 符号，建议先用分部积分展开。',
]

export function TeacherDashboardModal({ onClose, onVerifyUpdated }: Props) {
  const [tab, setTab] = useState<TeacherTab>('analytics')
  const [includeDemoClass, setIncludeDemoClass] = useState(true)
  const [analytics, setAnalytics] = useState<TeacherAnalytics | null>(null)
  const [tasks, setTasks] = useState<TeacherTaskCode[]>([])
  const [verifyQueue, setVerifyQueue] = useState<VerifyQueueItem[]>([])
  const [lectures, setLectures] = useState<MicroLectureItem[]>([])
  const [selectedLectureId, setSelectedLectureId] = useState<string>('')

  // Task creator state
  const [taskTitle, setTaskTitle] = useState('高数第 4 周 · 链式法则与极值随堂测')
  const [taskTypes, setTaskTypes] = useState<ProblemType[]>(['derivative', 'extrema'])
  const [taskCount, setTaskCount] = useState(3)
  const [taskMode, setTaskMode] = useState<BattleMode>('challenge')
  const [taskNote, setTaskNote] = useState('请先在草稿纸上完整推导，再回填验证。')
  const [creatingTask, setCreatingTask] = useState(false)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  // Verify comment drafts
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})

  // Micro-lecture creator state
  const [lectureMode, setLectureMode] = useState<'ai' | 'video'>('ai')
  const [lecTopic, setLecTopic] = useState<ProblemType>('derivative')
  const [lecTitle, setLecTitle] = useState('30 秒讲透 sin(x²) 链式求导')
  const [lecExpr, setLecExpr] = useState('sin(x**2)')
  const [lecVideoUrl, setLecVideoUrl] = useState('')
  const [generatingLec, setGeneratingLec] = useState(false)

  const [banner, setBanner] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    api.getTeacherAnalytics(includeDemoClass).then((a) => {
      if (mounted) setAnalytics(a)
    })
    return () => {
      mounted = false
    }
  }, [includeDemoClass])

  useEffect(() => {
    let mounted = true
    Promise.all([api.listTeacherTasks(), api.getVerifyQueue(), api.getMicroLectures()]).then(([t, v, l]) => {
      if (!mounted) return
      setTasks(t)
      setVerifyQueue(v)
      setLectures(l)
      if (l.length > 0 && !selectedLectureId) {
        setSelectedLectureId(l[0].videoId)
      }
    })
    return () => {
      mounted = false
    }
  }, [selectedLectureId])

  const pendingCount = verifyQueue.filter((q) => q.status === 'pending').length
  const activeLecture = lectures.find((l) => l.videoId === selectedLectureId) || lectures[0] || null

  const handleCreateTask = async () => {
    setCreatingTask(true)
    setBanner(null)
    try {
      const created = await api.createTeacherTask({
        title: taskTitle,
        problemTypes: taskTypes,
        count: taskCount,
        mode: taskMode,
        teacherNote: taskNote,
      })
      const refreshed = await api.listTeacherTasks()
      setTasks(refreshed)
      setBanner(`已生成课堂挑战码 ${created.taskCode}，学生端输入即可进入同题型棋局。`)
    } finally {
      setCreatingTask(false)
    }
  }

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      window.setTimeout(() => setCopiedCode(null), 1600)
    } catch {
      setBanner(`口令：${code}（可手动复制给学生）`)
    }
  }

  const handleVerifyApprove = async (entryId: string) => {
    const comment = commentDrafts[entryId] || QUICK_COMMENTS[0]
    const next = await api.submitTeacherVerify(entryId, comment, true)
    setVerifyQueue(next)
    setBanner('已完成教师核验并同步至学生端错题本。')
    onVerifyUpdated?.()
  }

  const handleGenerateAiLecture = async () => {
    setGeneratingLec(true)
    setBanner(null)
    try {
      const created = await api.generateMicroLectureScript(lecTopic, lecTitle, lecExpr)
      const list = await api.getMicroLectures()
      setLectures(list)
      setSelectedLectureId(created.videoId)
      setBanner('已生成 AI 板书微课草稿，请点击播放器右上角「核验/编辑脚本」确认后发布。')
    } finally {
      setGeneratingLec(false)
    }
  }

  const handleAddExternalVideo = async () => {
    if (!lecVideoUrl.trim()) {
      setBanner('请先输入公开合规的 MP4 / WebM 视频地址。')
      return
    }
    const newItem: MicroLectureItem = {
      videoId: `mv-link-${Date.now().toString(36)}`,
      title: lecTitle.trim() || '教师示范教学微视频',
      topic: lecTopic,
      sourceType: 'link',
      videoUrl: lecVideoUrl.trim(),
      teacherVerified: true,
      notice: '✓ 教师实录 / 公开合规微课视频',
    }
    const next = await api.saveMicroLecture(newItem)
    setLectures(next)
    setSelectedLectureId(newItem.videoId)
    setLecVideoUrl('')
    setBanner('已绑定教师教学微视频并同步至对应章节微教材。')
  }

  const modalNode = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-4xl max-h-[92dvh] ui-surface rounded-t-2xl md:rounded-2xl flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        {/* Top Bar */}
        <div className="shrink-0 px-4 py-3.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent)', color: '#ffffff' }}
            >
              <GraduationCap className="w-4 h-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm md:text-base font-bold ui-text-primary truncate">教师教学与核验工作台</h2>
                <span
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-medium"
                  style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                >
                  <ShieldCheck className="w-3 h-3" />
                  脱敏合规
                </span>
              </div>
              <p className="text-[11px] ui-text-muted truncate">
                学情热力洞察 · 6 位课堂挑战码 · 错题核验批注 · 双通道微课发布
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2.5 rounded-[9px] ui-elevated text-xs font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            返回学生端
          </button>
        </div>

        {/* Clean Segmented Navigation (No clunky horizontal scrollbar!) */}
        <div className="shrink-0 px-4 py-2.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'analytics' as const, label: '学情看板', icon: BarChart3 },
            { id: 'tasks' as const, label: '课堂挑战码', icon: KeyRound },
            { id: 'verify' as const, label: '错题核验', icon: ClipboardCheck, badge: pendingCount },
            { id: 'lectures' as const, label: '双通道微课', icon: Video },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id)
                  setBanner(null)
                }}
                className={`px-3 py-1.5 rounded-[9px] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  active ? 'ui-pill-active' : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className="px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums"
                    style={
                      active
                        ? { background: 'var(--accent)', color: '#ffffff' }
                        : { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                    }
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
          {banner && (
            <div
              className="px-3.5 py-2.5 rounded-[10px] text-xs font-medium flex items-center justify-between gap-2"
              style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
            >
              <span>{banner}</span>
              <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-75 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: ANALYTICS */}
          {tab === 'analytics' && analytics && (
            <div className="space-y-3.5">
              <div className="rounded-[12px] ui-elevated px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] ui-text-muted leading-snug">{analytics.dataNotice}</span>
                <label className="flex items-center gap-1.5 text-xs font-medium ui-text-primary cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={includeDemoClass}
                    onChange={(e) => setIncludeDemoClass(e.target.checked)}
                    className="accent-[#5b46f5]"
                  />
                  融合 42 人示范班
                </label>
              </div>

              {/* Bento KPI Row */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-[12px] ui-elevated p-3.5 space-y-1">
                  <div className="text-[11px] ui-text-muted">累计作答人次</div>
                  <div className="text-xl md:text-2xl font-bold tabular-nums ui-text-primary">
                    {analytics.totalAttempts}
                  </div>
                </div>
                <div className="rounded-[12px] ui-elevated p-3.5 space-y-1">
                  <div className="text-[11px] ui-text-muted">活跃样本人数</div>
                  <div className="text-xl md:text-2xl font-bold tabular-nums ui-text-primary">
                    {analytics.activeStudentsMock}
                  </div>
                </div>
                <div className="rounded-[12px] ui-elevated p-3.5 space-y-1">
                  <div className="text-[11px] ui-text-muted">班级整体正确率</div>
                  <div className="text-xl md:text-2xl font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                    {Math.round(analytics.overallAccuracy * 100)}%
                  </div>
                </div>
              </div>

              {/* Heatmap Bars + Top Mistakes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-[14px] ui-elevated p-4 space-y-3">
                  <div className="text-xs font-semibold ui-text-primary">分题型掌握度与红印分布</div>
                  <div className="space-y-2.5">
                    {analytics.byProblemType.map((row) => {
                      const pct = Math.round(row.accuracy * 100)
                      return (
                        <div key={row.problemType} className="space-y-1">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="ui-text-primary font-medium">{row.label}</span>
                            <span className="ui-text-muted">
                              正确率 <strong className="ui-text-primary">{pct}%</strong> · 红印 {row.redMarkCount}
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden ui-surface">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                background: pct < 70 ? 'var(--semantic-warn)' : 'var(--accent)',
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="rounded-[14px] ui-elevated p-4 space-y-3">
                  <div className="text-xs font-semibold ui-text-primary">高频错因聚类 Top 3</div>
                  <div className="space-y-2">
                    {analytics.topMistakes.map((m, i) => (
                      <div key={i} className="p-2.5 rounded-[10px] ui-surface flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 tabular-nums"
                            style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                          >
                            {i + 1}
                          </span>
                          <span className="ui-text-primary font-medium truncate">{m.tag}</span>
                        </div>
                        <span className="shrink-0 text-[11px] ui-text-muted tabular-nums">
                          {m.count} 次 ({Math.round(m.ratio * 100)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* AI Teaching Suggestion with Mandatory Human Verification Notice */}
              <div
                className="rounded-[14px] p-4 space-y-1.5"
                style={{ background: 'var(--accent-soft)' }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI 备课与讲评建议（须由教师核验）
                  </span>
                </div>
                <p className="text-xs md:text-[13px] ui-text-primary leading-relaxed">
                  {analytics.aiTeachingSuggestion}
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: 6-DIGIT CLASSROOM / ROOMMATE CHALLENGE CODES */}
          {tab === 'tasks' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-[14px] ui-elevated p-4 space-y-3">
                <div className="text-xs font-semibold ui-text-primary">一键生成课堂 / 室友挑战码</div>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-[9px] ui-input text-xs"
                  placeholder="任务标题"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {PROBLEM_TYPES.map((pt) => {
                    const active = taskTypes.includes(pt.id)
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() =>
                          setTaskTypes((prev) =>
                            prev.includes(pt.id) ? prev.filter((x) => x !== pt.id) : [...prev, pt.id],
                          )
                        }
                        className="px-2.5 py-1.5 rounded-[8px] text-[11px] font-medium cursor-pointer border transition text-left"
                        style={
                          active
                            ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                            : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                        }
                      >
                        {pt.label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="ui-text-muted">题量</span>
                    {[2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setTaskCount(n)}
                        className={`w-7 h-7 rounded-[7px] font-semibold cursor-pointer tabular-nums ${
                          taskCount === n ? 'ui-pill-active' : 'ui-surface ui-text-secondary'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="p-0.5 rounded-[8px] ui-surface border border-[var(--border-subtle)] flex items-center">
                    {(['practice', 'challenge'] as BattleMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTaskMode(m)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium cursor-pointer ${
                          taskMode === m ? 'ui-pill-active' : 'ui-text-secondary'
                        }`}
                      >
                        {m === 'challenge' ? '挑战5血' : '练习'}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={taskNote}
                  onChange={(e) => setTaskNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-[9px] ui-input text-xs"
                  placeholder="给学生的课堂提示"
                />
                <button
                  type="button"
                  disabled={creatingTask || taskTypes.length === 0}
                  onClick={() => void handleCreateTask()}
                  className="w-full h-9 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {creatingTask ? '生成中...' : '生成 6 位挑战口令'}
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold ui-text-primary">已发布口令（学生端首页直接输入即可进局）</div>
                <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                  {tasks.map((t) => (
                    <div key={t.taskCode} className="p-3.5 rounded-[12px] ui-elevated space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-2 py-0.5 rounded-[6px] font-mono font-bold tracking-wider"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {t.taskCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(t.taskCode)}
                          className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === t.taskCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedCode === t.taskCode ? '已复制' : '复制口令'}
                        </button>
                      </div>
                      <div className="font-semibold ui-text-primary">{t.title}</div>
                      <div className="text-[11px] ui-text-muted">
                        {t.count} 题 · {t.mode === 'challenge' ? '挑战模式' : '练习模式'} · {t.createdAt}
                      </div>
                      {t.teacherNote && <div className="text-[11px] ui-text-secondary">提示：{t.teacherNote}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: STUDENT WRONG-NOTEBOOK VERIFICATION QUEUE */}
          {tab === 'verify' && (
            <div className="space-y-3">
              <div className="text-xs ui-text-muted">
                学生在错题本发起「请求教师核验」后将汇总于此；核验通过后，学生端错题卡与 A4 讲义同步加盖绿色认证章。
              </div>
              {verifyQueue.length === 0 ? (
                <div className="py-10 text-center text-xs ui-text-muted">暂无核验请求</div>
              ) : (
                verifyQueue.map((item) => (
                  <div key={item.entryId} className="p-4 rounded-[14px] ui-elevated space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold shrink-0"
                          style={
                            item.status === 'verified'
                              ? { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                              : { background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }
                          }
                        >
                          {item.status === 'verified' ? '✓ 教师已核验' : '待核验'}
                        </span>
                        <span className="font-semibold ui-text-primary truncate">{formatHumanMathText(item.stem)}</span>
                      </div>
                      <span className="text-[11px] ui-text-muted shrink-0">{item.updatedAt}</span>
                    </div>

                    <div className="px-3 py-2 rounded-[9px] ui-surface space-y-1">
                      <div className="text-[11px] ui-text-muted flex flex-wrap items-center gap-1.5">
                        <span>SymPy 独立验算正解：</span>
                        <span className="ui-text-primary text-xs">
                          <MathLatex latex={sympyToHumanLatex(item.standardDisplay)} />
                        </span>
                      </div>
                      <div className="ui-text-secondary">
                        <strong className="ui-text-primary">学生疑问：</strong>
                        {item.studentQuestion}
                      </div>
                    </div>

                    {item.status === 'verified' ? (
                      <div
                        className="px-3 py-2 rounded-[9px] text-xs"
                        style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                      >
                        <strong>教师核验批注：</strong>
                        <span className="ui-text-primary">{item.teacherComment}</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_COMMENTS.map((qc, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setCommentDrafts((d) => ({ ...d, [item.entryId]: qc }))}
                              className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary cursor-pointer"
                            >
                              快捷批注 #{i + 1}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={commentDrafts[item.entryId] ?? ''}
                            onChange={(e) => setCommentDrafts((d) => ({ ...d, [item.entryId]: e.target.value }))}
                            placeholder="输入教师核验批注（可点上方快捷批注）"
                            className="flex-1 px-3 py-2 rounded-[9px] ui-input text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleVerifyApprove(item.entryId)}
                            className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            确认核验
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: DUAL-CHANNEL MICRO-LECTURES */}
          {tab === 'lectures' && (
            <div className="space-y-4">
              {/* Creator Panel */}
              <div className="rounded-[14px] ui-elevated p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold ui-text-primary">新增教学微课（双通道）</div>
                  <div className="p-0.5 rounded-[8px] ui-surface border border-[var(--border-subtle)] flex items-center">
                    <button
                      type="button"
                      onClick={() => setLectureMode('ai')}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium cursor-pointer ${
                        lectureMode === 'ai' ? 'ui-pill-active' : 'ui-text-secondary'
                      }`}
                    >
                      AI 生成板书微课
                    </button>
                    <button
                      type="button"
                      onClick={() => setLectureMode('video')}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium cursor-pointer ${
                        lectureMode === 'video' ? 'ui-pill-active' : 'ui-text-secondary'
                      }`}
                    >
                      绑定 MP4 / 外链
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={lecTopic}
                    onChange={(e) => setLecTopic(e.target.value as ProblemType)}
                    className="px-3 py-2 rounded-[9px] ui-input text-xs cursor-pointer"
                  >
                    {PROBLEM_TYPES.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={lecTitle}
                    onChange={(e) => setLecTitle(e.target.value)}
                    placeholder="微课标题"
                    className="sm:col-span-2 px-3 py-2 rounded-[9px] ui-input text-xs"
                  />
                </div>

                {lectureMode === 'ai' ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={lecExpr}
                      onChange={(e) => setLecExpr(e.target.value)}
                      placeholder="核心表达式，如 sin(x**2) 或 x*sin(x)"
                      className="flex-1 px-3 py-2 rounded-[9px] ui-input font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={generatingLec}
                      onClick={() => void handleGenerateAiLecture()}
                      className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {generatingLec ? '生成分镜中...' : '3 秒生成动态板书微课'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={lecVideoUrl}
                      onChange={(e) => setLecVideoUrl(e.target.value)}
                      placeholder="粘贴公开合规 MP4 / WebM 视频直链"
                      className="flex-1 px-3 py-2 rounded-[9px] ui-input text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddExternalVideo()}
                      className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      绑定并发布视频
                    </button>
                  </div>
                )}
              </div>

              {/* Lecture Selector + Editable Player */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {lectures.map((lec) => (
                  <button
                    key={lec.videoId}
                    type="button"
                    onClick={() => setSelectedLectureId(lec.videoId)}
                    className={`px-3 py-1.5 rounded-[9px] text-xs font-medium whitespace-nowrap cursor-pointer transition ${
                      activeLecture?.videoId === lec.videoId
                        ? 'ui-pill-active'
                        : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    {lec.teacherVerified ? '✓ ' : '· '}
                    {lec.title}
                  </button>
                ))}
              </div>

              {activeLecture && (
                <MicroLecturePlayer
                  lecture={activeLecture}
                  editable
                  onSaveLecture={async (updated) => {
                    const next = await api.saveMicroLecture(updated)
                    setLectures(next)
                    setBanner(updated.teacherVerified ? '微课已通过教师核验并同步学生端。' : '微课脚本草稿已保存。')
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode
}
