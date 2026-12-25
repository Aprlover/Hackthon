import {
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Link2,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  api,
  clearSessionTeacherKey,
  getSessionTeacherKey,
  setSessionTeacherKey,
  VIDEO_UPLOAD_MAX_BYTES,
} from '../api'
import type {
  BattleMode,
  MicroLectureItem,
  ProblemType,
  TeacherAnalytics,
  TeacherTaskCode,
  VerifyQueueItem,
} from '../types'
import {
  buildDemoGeneratedLecture,
  getDemoTeacherAnalytics,
  loadLocalLectures,
  loadLocalTasks,
  loadLocalVerifyQueue,
} from '../data/v4DemoStore'
import { sympyToHumanLatex } from '../utils/mathFormat'
import { loadSessionTeacherTasks, saveSessionTeacherTasks } from '../utils/v5LearningStore'
import { AnimatedModal } from './AnimatedModal'
import { MathLatex } from './MathLatex'
import { RichMathText } from './RichMathText'
import { MicroLecturePlayer } from './MicroLecturePlayer'
import { QuestionStats } from './ClassAssignments'
import type { SchoolClass } from '../types'
import { QrProjectionModal } from './QrProjectionModal'

interface Props {
  onClose: () => void
  onVerifyUpdated?: () => void
}

type TeacherTab = 'analytics' | 'tasks' | 'verify' | 'lectures'
type LectureCreateMode = 'upload' | 'link' | 'ai'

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

function formatShortTime(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function TeacherDashboardModal({ onClose, onVerifyUpdated }: Props) {
  const [tab, setTab] = useState<TeacherTab>('analytics')

  // Teacher Key auth (strictly in page memory — NEVER hardcoded, NEVER written to localStorage/URLs)
  const [teacherKey, setTeacherKey] = useState<string>(() => getSessionTeacherKey())
  const [keyDraft, setKeyDraft] = useState<string>(() => getSessionTeacherKey())
  const [showKeyText, setShowKeyText] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [demoSandbox, setDemoSandbox] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const canViewDashboard = unlocked || demoSandbox

  const [includeDemoClass, setIncludeDemoClass] = useState(false)
  const [analytics, setAnalytics] = useState<TeacherAnalytics | null>(null)
  const [tasks, setTasks] = useState<TeacherTaskCode[]>(() => loadSessionTeacherTasks())
  const [qrTask, setQrTask] = useState<TeacherTaskCode | null>(null)
  const [verifyQueue, setVerifyQueue] = useState<VerifyQueueItem[]>([])
  const [lectures, setLectures] = useState<MicroLectureItem[]>([])
  const [selectedLectureId, setSelectedLectureId] = useState<string>('')
  const [loadingData, setLoadingData] = useState(false)

  const [groups, setGroups] = useState<SchoolClass[]>([])
  const [groupCode, setGroupCode] = useState('')
  const [groupName, setGroupName] = useState('')
  const [addingClass, setAddingClass] = useState(false)
  const [statsCode, setStatsCode] = useState('')
  const [refreshIndex, setRefreshIndex] = useState(0)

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
  const [verifyingId, setVerifyingId] = useState<string | null>(null)

  // Micro-lecture creator state (3 channels: local MP4/WebM upload, HTTPS link, AI storyboard)
  const [lectureMode, setLectureMode] = useState<LectureCreateMode>('upload')
  const [lecTopic, setLecTopic] = useState<ProblemType>('derivative')
  const [lecTitle, setLecTitle] = useState('30 秒讲透 sin(x²) 链式求导')
  const [lecExpr, setLecExpr] = useState('sin(x**2)')
  const [lecVideoUrl, setLecVideoUrl] = useState('')
  const [lecFile, setLecFile] = useState<File | null>(null)
  const [lecPublishNow, setLecPublishNow] = useState(false)
  const [submittingLec, setSubmittingLec] = useState(false)

  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const handleAuthFailure = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.status === 403 || e.status === 503)) {
      setUnlocked(false)
      setAuthError(e.detail)
      return true
    }
    return false
  }, [])

  const loadAllTeacherData = useCallback(
    async (keyToUse: string, demoFlag: boolean) => {
      setLoadingData(true)
      setAuthError(null)
      try {
        const [a, v, l] = await Promise.all([
          api.getTeacherAnalytics(demoFlag, keyToUse),
          api.getVerifyQueue(keyToUse),
          api.getMicroLectures(undefined, keyToUse),
        ])
        setAnalytics(a)
        setVerifyQueue(v)
        setLectures(l)
        setSelectedLectureId((prev) => (prev && l.some((x) => x.videoId === prev) ? prev : l[0]?.videoId || ''))
        setDemoSandbox(false)
        setUnlocked(true)
        setTeacherKey(keyToUse)
        setSessionTeacherKey(keyToUse)
        return true
      } catch (e) {
        if (!handleAuthFailure(e)) {
          setBanner({ kind: 'err', text: e instanceof Error ? e.message : '加载教师数据失败' })
        }
        return false
      } finally {
        setLoadingData(false)
      }
    },
    [handleAuthFailure],
  )

  // Auto-load if teacher already unlocked in this page session
  useEffect(() => {
    const existing = getSessionTeacherKey()
    if (existing) {
      void loadAllTeacherData(existing, includeDemoClass)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Reload analytics when includeDemoClass toggles while unlocked or in judge demo sandbox
  useEffect(() => {
    if (demoSandbox) {
      setAnalytics(getDemoTeacherAnalytics(includeDemoClass))
      return
    }
    if (!unlocked || !teacherKey) return
    let mounted = true
    api
      .getTeacherAnalytics(includeDemoClass, teacherKey)
      .then((a) => {
        if (mounted) setAnalytics(a)
      })
      .catch((e) => {
        if (mounted && !handleAuthFailure(e)) {
          setBanner({ kind: 'err', text: e instanceof Error ? e.message : '刷新学情看板失败' })
        }
      })
    return () => {
      mounted = false
    }
  }, [includeDemoClass, unlocked, demoSandbox, teacherKey, handleAuthFailure])

  const enterJudgeDemoSandbox = () => {
    setAuthError(null)
    setUnlocked(false)
    setDemoSandbox(true)
    setAnalytics(getDemoTeacherAnalytics(includeDemoClass))
    const demoVerify = loadLocalVerifyQueue()
    const demoLectures = loadLocalLectures()
    const demoTasks = loadLocalTasks()
    setVerifyQueue(demoVerify)
    setLectures(demoLectures)
    setTasks(demoTasks)
    setSelectedLectureId(demoLectures[0]?.videoId || '')
    setBanner({
      kind: 'ok',
      text: '已进入「评审免密示范舱」（42 人合成演示数据 · 本地交互演练，不写入真实班级库）。',
    })
  }

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = keyDraft.trim()
    if (!clean) {
      setAuthError('请先输入教师访问密钥（GAMBIT_TEACHER_KEY）。')
      return
    }
    setUnlocking(true)
    setAuthError(null)
    setBanner(null)
    try {
      await loadAllTeacherData(clean, includeDemoClass)
    } finally {
      setUnlocking(false)
    }
  }

  const handleLock = () => {
    clearSessionTeacherKey()
    setGroupCode('')
    setGroups([])
    setTasks([])
    setStatsCode('')
    setTeacherKey('')
    setKeyDraft('')
    setUnlocked(false)
    setDemoSandbox(false)
    setAnalytics(null)
    setVerifyQueue([])
    setLectures([])
    setBanner(null)
    setAuthError(null)
  }

  const pendingByQuestion = useMemo(() => {
    const groups = new Map<string, { stem: string; count: number }>()
    for (const item of verifyQueue) {
      if (item.status !== 'pending') continue
      const key = JSON.stringify([item.problemType, item.stem, item.standardDisplay])
      const group = groups.get(key)
      if (group) group.count++
      else groups.set(key, { stem: item.stem, count: 1 })
    }
    return Array.from(groups.values()).sort((a, b) => b.count - a.count)
  }, [verifyQueue])
  const pendingCount = verifyQueue.filter((q) => q.status === 'pending').length
  const activeLecture = lectures.find((l) => l.videoId === selectedLectureId) || lectures[0] || null

  useEffect(() => {
    if (tab !== 'tasks' || !unlocked || demoSandbox || !teacherKey) return
    let active = true
    void Promise.all([api.listClasses(teacherKey), api.teacherTasks(teacherKey)]).then(([items, history]) => {
      if (!active) return
      setGroups(items)
      setTasks(history)
    }).catch(e => {
      if (active && !handleAuthFailure(e)) setBanner({ kind: 'err', text: '班级与历史作业同步失败，请检查服务器版本。' })
    })
    return () => { active = false }
  }, [tab, unlocked, demoSandbox, teacherKey, refreshIndex, handleAuthFailure])

  const addClass = async () => {
    setAddingClass(true)
    try {
      const item = await api.createClass(groupName.trim(), teacherKey)
      setGroupName('')
      setGroups(prev => [item, ...prev])
      setGroupCode(item.classCode)
      setRefreshIndex(v => v + 1)
    } catch (e) {
      if (!handleAuthFailure(e)) setBanner({ kind: 'err', text: e instanceof Error ? e.message : '创建失败' })
    } finally {
      setAddingClass(false)
    }
  }

  const handleCreateTask = async () => {
    if (demoSandbox) {
      const code = String(Math.floor(100000 + Math.random() * 900000))
      const created: TeacherTaskCode = {
        taskCode: code,
        title: taskTitle.trim() || '课堂随堂微积分挑战',
        problemTypes: taskTypes,
        count: taskCount,
        mode: taskMode,
        teacherNote: taskNote.trim(),
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      }
      setTasks((prev) => [created, ...prev])
      setBanner({
        kind: 'ok',
        text: `【示范舱预览】已生成演练口令 ${created.taskCode}，可点击「大屏二维码」预览课堂投影效果（真实发卷请用教师密钥登录）。`,
      })
      return
    }
    setCreatingTask(true)
    setBanner(null)
    try {
      const created = await api.createTeacherTask(
        {
          title: taskTitle.trim() || '课堂随堂微积分挑战',
          problemTypes: taskTypes,
          count: taskCount,
          mode: taskMode,
          teacherNote: taskNote.trim(),
          classCode: groupCode || undefined,
        },
        teacherKey,
      )
      setTasks((prev) => {
        const next = [created, ...prev.filter((t) => t.taskCode !== created.taskCode)]
        saveSessionTeacherTasks(next)
        return next
      })
      setBanner({
        kind: 'ok',
        text: created.className
          ? '已投递至「' + created.className + '」的 ' + created.delivered + ' 个收件箱，口令 ' + created.taskCode
          : `已生成课堂作业口令 ${created.taskCode}，可点击「大屏二维码」投影给全班扫码协同攻坚。`,
      })
    } catch (e) {
      if (!handleAuthFailure(e)) {
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '生成课堂口令失败' })
      }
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
      setBanner({ kind: 'ok', text: `口令：${code}（可手动复制给学生）` })
    }
  }

  const handleVerifyDecision = async (entryId: string, approved: boolean) => {
    const comment = (commentDrafts[entryId] || (approved ? QUICK_COMMENTS[0] : '请复核关键推导步骤与符号后重新提交核验。')).trim()
    if (demoSandbox) {
      setVerifyQueue((prev) =>
        prev.map((item) =>
          item.entryId === entryId
            ? {
                ...item,
                status: approved ? 'approved' : 'needs_revision',
                teacherVerified: approved,
                teacherComment: comment,
                updatedAt: '刚刚（示范舱演练）',
              }
            : item,
        ),
      )
      setBanner({
        kind: 'ok',
        text: approved
          ? '【示范舱演练】已模拟批准通过核验并签发翡翠认证章与教师批注。'
          : '【示范舱演练】已模拟退回修改并附带教师修改建议。',
      })
      return
    }
    setVerifyingId(entryId)
    setBanner(null)
    try {
      await api.submitTeacherVerify(entryId, comment, approved, teacherKey)
      const nextQueue = await api.getVerifyQueue(teacherKey)
      setVerifyQueue(nextQueue)
      setBanner({
        kind: 'ok',
        text: approved
          ? '已批准通过核验，学生端错题本刷新后将显示绿色认证章与批注。'
          : '已退回修改，学生端错题本将收到教师修改建议并可重新提问。',
      })
      onVerifyUpdated?.()
    } catch (e) {
      if (!handleAuthFailure(e)) {
        if (e instanceof ApiError && e.status === 409) {
          const nextQueue = await api.getVerifyQueue(teacherKey).catch(() => verifyQueue)
          setVerifyQueue(nextQueue)
        }
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '提交核验结论失败' })
      }
    } finally {
      setVerifyingId(null)
    }
  }

  const handleUploadLocalVideo = async () => {
    if (demoSandbox) {
      setBanner({ kind: 'ok', text: '【示范舱提示】本地 MP4 上传写入服务器需输入教师密钥；你可在下方切换到「AI 3B1B 分镜」零等待体验微课生成与播放。' })
      return
    }
    if (!lecFile) {
      setBanner({ kind: 'err', text: '请先选择本地 MP4 或 WebM 视频文件（上限 25 MB）。' })
      return
    }
    if (lecFile.size > VIDEO_UPLOAD_MAX_BYTES) {
      setBanner({ kind: 'err', text: '视频单文件最多 25 MB，请压缩后重新选择。' })
      return
    }
    setSubmittingLec(true)
    setBanner(null)
    try {
      const created = await api.uploadMicroLectureFile(
        lecFile,
        {
          title: lecTitle.trim() || lecFile.name.replace(/\.(mp4|webm)$/i, ''),
          topic: lecTopic,
          teacherVerified: lecPublishNow,
        },
        teacherKey,
      )
      const list = await api.getMicroLectures(undefined, teacherKey)
      setLectures(list)
      setSelectedLectureId(created.videoId)
      setLecFile(null)
      setBanner({
        kind: 'ok',
        text: created.teacherVerified
          ? '视频已上传并发布给学生端微教材。'
          : '视频已上传为教师草稿，可在下方安全预览，核验无误后点击「发布给学生」。',
      })
    } catch (e) {
      if (!handleAuthFailure(e)) {
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '视频上传失败' })
      }
    } finally {
      setSubmittingLec(false)
    }
  }

  const handleAddExternalVideo = async () => {
    if (demoSandbox) {
      setBanner({ kind: 'ok', text: '【示范舱提示】绑定外部公开视频写入班级库需输入教师密钥；你可切换到「AI 3B1B 分镜」现场试玩生成与审阅发布。' })
      return
    }
    if (!lecVideoUrl.trim()) {
      setBanner({ kind: 'err', text: '请先输入有效的公开 HTTPS 视频链接。' })
      return
    }
    setSubmittingLec(true)
    setBanner(null)
    try {
      const created = await api.createExternalVideo(
        {
          title: lecTitle.trim() || '教师示范教学微视频',
          topic: lecTopic,
          videoUrl: lecVideoUrl.trim(),
          sourceType: 'link',
          teacherVerified: lecPublishNow,
        },
        teacherKey,
      )
      const list = await api.getMicroLectures(undefined, teacherKey)
      setLectures(list)
      setSelectedLectureId(created.videoId)
      setLecVideoUrl('')
      setBanner({
        kind: 'ok',
        text: created.teacherVerified ? '已绑定外链微课并发布至对应章节。' : '外链微课已保存为草稿，核验后可一键发布。',
      })
    } catch (e) {
      if (!handleAuthFailure(e)) {
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '绑定外链微课失败' })
      }
    } finally {
      setSubmittingLec(false)
    }
  }

  const handleGenerateAiLecture = async () => {
    if (demoSandbox) {
      const created = buildDemoGeneratedLecture(lecTopic, lecTitle, lecExpr)
      setLectures((prev) => [created, ...prev])
      setSelectedLectureId(created.videoId)
      setBanner({ kind: 'ok', text: '【示范舱演练】已 1 秒生成 3B1B 动态板书微课草稿，请在下方审阅播放并点击「发布给学生」体验核验闭环。' })
      return
    }
    setSubmittingLec(true)
    setBanner(null)
    try {
      const created = await api.generateMicroLectureScript(
        lecTopic,
        lecTitle.trim() || '微积分核心概念动态板书',
        lecExpr,
        teacherKey,
      )
      const list = await api.getMicroLectures(undefined, teacherKey)
      setLectures(list)
      setSelectedLectureId(created.videoId)
      setBanner({ kind: 'ok', text: '已生成 AI 板书微课草稿，请在下方审阅播放后点击「发布给学生」。' })
    } catch (e) {
      if (!handleAuthFailure(e)) {
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '生成 AI 分镜失败' })
      }
    } finally {
      setSubmittingLec(false)
    }
  }

  const handleTogglePublish = async (videoId: string, nextVerified: boolean) => {
    if (demoSandbox) {
      setLectures((prev) =>
        prev.map((l) => (l.videoId === videoId ? { ...l, teacherVerified: nextVerified } : l)),
      )
      setBanner({
        kind: 'ok',
        text: nextVerified
          ? '【示范舱演练】微课已点亮「✓ 教师已核验」发布徽章！'
          : '【示范舱演练】已撤回为教师草稿状态。',
      })
      return
    }
    setBanner(null)
    try {
      await api.publishMicroLecture(videoId, nextVerified, teacherKey)
      const list = await api.getMicroLectures(undefined, teacherKey)
      setLectures(list)
      setBanner({
        kind: 'ok',
        text: nextVerified ? '微课已通过核验并发布至学生端微教材。' : '已将该微课撤回为教师草稿（学生端不再可见）。',
      })
    } catch (e) {
      if (!handleAuthFailure(e)) {
        setBanner({ kind: 'err', text: e instanceof Error ? e.message : '更新微课发布状态失败' })
      }
    }
  }

  return (
    <>
      <AnimatedModal
        onClose={onClose}
        zIndexClass="z-[85]"
        staggerMs={32}
        panelClassName="w-full md:max-w-4xl max-h-[calc(var(--vh,1vh)*92)] ui-surface rounded-t-[24px] md:rounded-[24px] border border-[var(--border-strong)] flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        {(requestClose) => (
          <>
        {/* Top Bar */}
        <div className="shrink-0 px-4 py-3.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <GraduationCap className="w-4 h-4" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm md:text-base font-bold ui-text-primary truncate">教师教学与核验工作台</h2>
                {unlocked && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold"
                    style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    已鉴权
                  </span>
                )}
                {demoSandbox && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10px] font-semibold"
                    style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
                  >
                    <Sparkles className="w-3 h-3" />
                    评审示范舱（本地模拟）
                  </span>
                )}
              </div>
              <p className="text-[11px] ui-text-muted truncate">
                学情热力洞察 · 6 位数字课堂口令 · 错题核验批注 · 双通道微课发布
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canViewDashboard && (
              <button
                type="button"
                onClick={handleLock}
                title={demoSandbox ? '切换至教师密钥登录真实班级' : '清除本次会话的教师密钥'}
                className="h-8 px-2.5 rounded-[9px] ui-elevated text-xs font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
              >
                {demoSandbox ? <KeyRound className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{demoSandbox ? '密钥登录' : '锁定'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="h-8 px-2.5 rounded-[9px] ui-elevated text-xs font-medium ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              返回学生端
            </button>
          </div>
        </div>

        {/* Teacher Access Key Unlock Gate (Zero Hardcoded Key + Zero-Friction Judge Demo Sandbox!) */}
        {!canViewDashboard ? (
          <div className="flex-1 overflow-y-auto p-5 md:p-8 flex items-center justify-center">
            <form
              onSubmit={handleUnlock}
              className="w-full max-w-md rounded-[18px] ui-elevated p-5 md:p-6 space-y-4 border border-[var(--border-subtle)]"
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold ui-text-primary">输入教师访问密钥</h3>
                  <p className="text-[11px] ui-text-muted mt-0.5">
                    密钥仅在当前页面内存中使用，绝不写入源码或学生端链接
                  </p>
                </div>
              </div>

              {authError && (
                <div
                  className="px-3 py-2 rounded-[10px] text-xs font-medium leading-relaxed"
                  style={{ background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }}
                >
                  {authError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium ui-text-secondary block">教师访问密钥（X-Teacher-Key）</label>
                <div className="relative">
                  <input
                    type={showKeyText ? 'text' : 'password'}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="输入服务器配置的 GAMBIT_TEACHER_KEY"
                    className="w-full pl-3 pr-10 py-2.5 rounded-[10px] ui-input font-mono text-[16px] md:text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyText((v) => !v)}
                    aria-label={showKeyText ? '隐藏密钥' : '显示密钥'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 ui-text-muted hover:ui-text-primary cursor-pointer"
                  >
                    {showKeyText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={unlocking}
                className="w-full h-10 rounded-[10px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <ShieldCheck className="w-4 h-4" />
                {unlocking ? '正在验证教师权限...' : '验证并进入教师工作台'}
              </button>

              <div className="relative py-1 flex items-center justify-center">
                <div className="absolute inset-x-0 h-px bg-[var(--border-subtle)]" />
                <span className="relative px-2.5 text-[10px] ui-text-muted ui-elevated">或无需密钥 · 赛题一评委体验通道</span>
              </div>

              <button
                type="button"
                onClick={enterJudgeDemoSandbox}
                className="w-full py-2.5 px-3.5 rounded-[12px] border text-left transition cursor-pointer hover:opacity-95 flex items-center justify-between gap-2.5"
                style={{
                  background: 'var(--relic-soft)',
                  borderColor: 'rgba(184, 144, 47, 0.45)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--relic)' }}>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    免密进入 · 评审教学示范舱（42 人合成演示数据）
                  </div>
                  <div className="text-[10.5px] ui-text-secondary mt-0.5 leading-snug">
                    无需教师密钥即可完整体验学情热力图、错题核验批注、3B1B 板书微课与大屏二维码（不写入真实数据库）
                  </div>
                </div>
                <Eye className="w-4 h-4 shrink-0" style={{ color: 'var(--relic)' }} />
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Clean Segmented Navigation */}
            <div className="shrink-0 px-4 py-2.5 md:px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                              ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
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
              <button
                type="button"
                disabled={loadingData}
                onClick={() => {
                  if (demoSandbox) {
                    setAnalytics(getDemoTeacherAnalytics(includeDemoClass))
                    setBanner({ kind: 'ok', text: '已刷新评审示范舱合成数据。' })
                    return
                  }
                  void loadAllTeacherData(teacherKey, includeDemoClass)
                }}
                title="刷新教师工作台数据"
                className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer shrink-0 disabled:opacity-45"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Main Body */}
            <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
              {banner && (
                <div
                  className="px-3.5 py-2.5 rounded-[10px] text-xs font-medium flex items-center justify-between gap-2"
                  style={
                    banner.kind === 'err'
                      ? { background: 'var(--semantic-err-soft)', color: 'var(--semantic-err)' }
                      : { background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }
                  }
                >
                  <span>{banner.text}</span>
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
                        className="accent-[#0a8a9c]"
                      />
                      加入 42 人合成演示数据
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
                        {(analytics.activeStudents ?? 0) + (includeDemoClass ? analytics.activeStudentsMock : 0)}
                      </div>
                      <div className="text-[10px] ui-text-muted tabular-nums">
                        实测 {analytics.activeStudents ?? 0}
                        {includeDemoClass ? ` + 示范 ${analytics.activeStudentsMock}` : ''}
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
                      {analytics.topMistakes.length === 0 ? (
                        <div className="py-6 text-center text-xs ui-text-muted">暂无错因记录</div>
                      ) : (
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
                      )}
                    </div>
                  </div>

                  {/* AI Teaching Suggestion with Mandatory Human Verification Notice */}
                  <div className="rounded-[14px] p-4 space-y-1.5" style={{ background: 'var(--accent-soft)' }}>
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

              {/* TAB 2: 6-DIGIT NUMERIC CLASSROOM CHALLENGE CODES */}
              {tab === 'tasks' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-[14px] ui-elevated p-4 space-y-3">
                    {!demoSandbox && <>
                      <div className="flex items-center justify-between text-xs">
                        <strong>作业接收班级</strong>
                        <button type="button" onClick={() => setRefreshIndex(v => v + 1)} className="ui-text-secondary p-1">刷新人数</button>
                      </div>
                      <div className="flex gap-2">
                        <input className="min-w-0 flex-1 ui-input px-3 rounded-lg text-base" maxLength={60} placeholder="新班级名称"
                          value={groupName} onChange={e => setGroupName(e.target.value)} />
                        <button type="button" disabled={addingClass || !groupName.trim()} className="px-3 h-10 rounded-lg text-xs order-cta disabled:opacity-50"
                          onClick={() => void addClass()}>创建班级</button>
                      </div>
                      <select aria-label="作业接收班级" className="w-full ui-input p-2 rounded-lg text-sm" value={groupCode}
                        onChange={e => setGroupCode(e.target.value)}>
                        <option value="">仅生成口令与二维码</option>
                        {groups.map(g => <option key={g.classCode} value={g.classCode}>{g.name} · {g.members} 人</option>)}
                      </select>
                      {groupCode && <div className="text-xs leading-relaxed space-y-1 p-3 rounded-xl" style={{ background: 'var(--accent-soft)' }}>
                        <p>班级码 <strong className="text-base tracking-widest" style={{ color: 'var(--accent)' }}>{groupCode}</strong></p>
                        <p className="ui-text-secondary">学生从「课堂码」加入一次即可。发布后自动送达，晚加入也能补收。</p>
                      </div>}
                    </>}
                    <div className="text-xs font-semibold ui-text-primary">发布课堂作业 · 生成 6 位口令</div>
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs"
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
                        {[2, 3, 4, 5].map((n) => (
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
                      className="w-full px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs"
                      placeholder="给学生的课堂提示"
                    />
                    <button
                      type="button"
                      disabled={creatingTask || taskTypes.length === 0}
                      onClick={() => void handleCreateTask()}
                      className="w-full h-9 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {creatingTask ? '生成中...' : groupCode && !demoSandbox ? '发布并推送给全班' : '生成 6 位数字口令'}
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold ui-text-primary">课堂作业 · 同卷独立作答</div>
                    <p className="text-xs ui-text-secondary">{demoSandbox ? '示范舱不发送真实作业。' : '最近 100 份作业。学生也可用六位口令或二维码直接参加本次作业。'}</p>
                    {tasks.length === 0 ? (
                      <div className="rounded-[12px] ui-elevated p-6 text-center text-xs ui-text-muted leading-relaxed">
                        点击左侧「生成 6 位数字口令」，即可获得实时可用的课堂挑战码，学生端首页输入 6 位数字即可直接开局。
                      </div>
                    ) : (
                      <div className="space-y-2 md:max-h-[580px] md:overflow-y-auto pr-1">
                        {tasks.map((t) => (
                          <div key={t.taskCode} className="p-3.5 rounded-[12px] ui-elevated space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="px-2.5 py-0.5 rounded-[6px] font-mono text-sm font-bold tracking-[0.18em]"
                                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                              >
                                {t.taskCode}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setQrTask(t)}
                                  className="px-2 py-1 rounded-[7px] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                                >
                                  <QrCode className="w-3 h-3" />
                                  大屏二维码
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCode(t.taskCode)}
                                  className="px-2 py-1 rounded-[7px] ui-surface-interactive text-[11px] ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedCode === t.taskCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  {copiedCode === t.taskCode ? '已复制' : '复制'}
                                </button>
                              </div>
                            </div>
                            <div className="font-semibold ui-text-primary">{t.title}</div>
                            <div className="text-[11px] ui-text-muted">
                              {t.count} 题 · {t.mode === 'challenge' ? '挑战模式' : '练习模式'} · {formatShortTime(t.createdAt)}
                            </div>
                            {!demoSandbox && <>
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="truncate ui-text-secondary">{t.className || '口令入局'}</span>
                                <button type="button" className="shrink-0 font-bold py-1.5 px-2 rounded-lg" style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}
                                  onClick={() => setStatsCode(statsCode === t.taskCode ? '' : t.taskCode)}>
                                  {statsCode === t.taskCode ? '收起统计' : '查看逐题错误率'}
                                </button>
                              </div>
                              {statsCode === t.taskCode && <QuestionStats code={t.taskCode} teacherKey={teacherKey} />}
                            </>}
                            {t.teacherNote && <div className="text-[11px] ui-text-secondary">提示：{t.teacherNote}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: STUDENT WRONG-NOTEBOOK VERIFICATION QUEUE */}
              {tab === 'verify' && (
                <div className="space-y-3">
                  <div className="text-xs ui-text-muted">
                    全班逐题统计请到「课堂挑战码」查看。此处仅显示主动提交的错题。学生在错题本发起「问老师」核验申请后将汇总于此；批准通过后加盖绿色认证章，退回修改后学生可按批注重新提问。
                  </div>
                  {pendingByQuestion.length > 0 && (
                    <section className="space-y-2 rounded-xl ui-surface p-3">
                      <h3 className="text-sm font-bold ui-text-primary">待核验按题汇总 · {pendingByQuestion.length} 题</h3>
                      <p className="text-xs ui-text-muted">按申请次数排序，处理后移出。次数不代表答错人数。</p>
                      {pendingByQuestion.map((group, i) => (
                        <div key={i} className="flex justify-between gap-3 text-xs ui-text-primary">
                          <span className="break-words min-w-0"><RichMathText text={group.stem} /></span>
                          <strong className="shrink-0" style={{color: 'var(--accent)'}}>{group.count} 次申请</strong>
                        </div>
                      ))}
                    </section>
                  )}
                  {verifyQueue.length === 0 ? (
                    <div className="py-10 text-center text-xs ui-text-muted rounded-[14px] ui-elevated">
                      当前暂无待处理的学生核验申请
                    </div>
                  ) : (
                    verifyQueue.map((item) => (
                      <div key={item.entryId} className="p-4 rounded-[14px] ui-elevated space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold shrink-0"
                              style={{ background: 'var(--semantic-warn-soft)', color: 'var(--semantic-warn)' }}
                            >
                              待核验
                            </span>
                            <span className="font-semibold ui-text-primary truncate"><RichMathText text={item.stem} /></span>
                          </div>
                          <span className="text-[11px] ui-text-muted shrink-0 tabular-nums">
                            {formatShortTime(item.requestedAt || item.updatedAt)}
                          </span>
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
                              className="flex-1 px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={verifyingId === item.entryId}
                                onClick={() => void handleVerifyDecision(item.entryId, false)}
                                className="h-9 px-3 rounded-[9px] ui-surface-interactive font-medium text-xs ui-text-secondary hover:ui-text-primary flex items-center gap-1 cursor-pointer disabled:opacity-45"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                退回修改
                              </button>
                              <button
                                type="button"
                                disabled={verifyingId === item.entryId}
                                onClick={() => void handleVerifyDecision(item.entryId, true)}
                                className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {verifyingId === item.entryId ? '提交中...' : '批准核验'}
                              </button>
                            </div>
                          </div>
                        </div>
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
                      <div className="text-xs font-semibold ui-text-primary">新增教学微课（上传 / 外链 / AI 分镜）</div>
                      <div className="p-0.5 rounded-[8px] ui-surface border border-[var(--border-subtle)] flex items-center">
                        {[
                          { id: 'upload' as const, label: '上传 MP4/WebM' },
                          { id: 'link' as const, label: 'HTTPS 外链' },
                          { id: 'ai' as const, label: 'AI 板书分镜' },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setLectureMode(m.id)}
                            className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                              lectureMode === m.id ? 'ui-pill-active' : 'ui-text-secondary'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={lecTopic}
                        onChange={(e) => setLecTopic(e.target.value as ProblemType)}
                        className="px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs cursor-pointer"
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
                        className="sm:col-span-2 px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs"
                      />
                    </div>

                    {lectureMode === 'upload' && (
                      <div className="space-y-2.5">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <label className="flex-1 px-3 py-2 rounded-[9px] ui-input text-xs flex items-center justify-between gap-2 cursor-pointer">
                            <span className="truncate ui-text-secondary">
                              {lecFile
                                ? `${lecFile.name} (${(lecFile.size / (1024 * 1024)).toFixed(2)} MB)`
                                : '选择本地 MP4 / WebM 视频文件（上限 25 MB）'}
                            </span>
                            <Upload className="w-3.5 h-3.5 shrink-0 ui-text-muted" />
                            <input
                              type="file"
                              accept="video/mp4,video/webm,.mp4,.webm"
                              className="hidden"
                              onChange={(e) => setLecFile(e.target.files?.[0] || null)}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={submittingLec || !lecFile}
                            onClick={() => void handleUploadLocalVideo()}
                            className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {submittingLec ? '上传中...' : lecPublishNow ? '上传并发布' : '上传为草稿'}
                          </button>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[11px] ui-text-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lecPublishNow}
                            onChange={(e) => setLecPublishNow(e.target.checked)}
                            className="accent-[#0a8a9c]"
                          />
                          上传后直接发布给学生端（默认先存草稿，安全预览后再发布）
                        </label>
                      </div>
                    )}

                    {lectureMode === 'link' && (
                      <div className="space-y-2.5">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="url"
                            value={lecVideoUrl}
                            onChange={(e) => setLecVideoUrl(e.target.value)}
                            placeholder="粘贴公开合规的 https:// MP4 / WebM 视频地址"
                            className="flex-1 px-3 py-2 rounded-[9px] ui-input text-[16px] md:text-xs"
                          />
                          <button
                            type="button"
                            disabled={submittingLec}
                            onClick={() => void handleAddExternalVideo()}
                            className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            {submittingLec ? '保存中...' : lecPublishNow ? '绑定并发布' : '存为草稿'}
                          </button>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[11px] ui-text-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lecPublishNow}
                            onChange={(e) => setLecPublishNow(e.target.checked)}
                            className="accent-[#0a8a9c]"
                          />
                          立即发布给学生端微教材
                        </label>
                      </div>
                    )}

                    {lectureMode === 'ai' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={lecExpr}
                          onChange={(e) => setLecExpr(e.target.value)}
                          placeholder="核心表达式，如 sin(x**2) 或 x*sin(x)"
                          className="flex-1 px-3 py-2 rounded-[9px] ui-input font-mono text-[16px] md:text-xs"
                        />
                        <button
                          type="button"
                          disabled={submittingLec}
                          onClick={() => void handleGenerateAiLecture()}
                          className="h-9 px-4 rounded-[9px] ui-btn-accent font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {submittingLec ? '生成分镜中...' : '生成 AI 板书草稿'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lecture Selector + Preview & Publish Control */}
                  {lectures.length === 0 ? (
                    <div className="rounded-[14px] ui-elevated p-6 text-center text-xs ui-text-muted">
                      服务器当前暂无教师微课记录，请使用上方「上传 MP4/WebM」「HTTPS 外链」或「AI 板书分镜」新建。
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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
                            {lec.teacherVerified ? '✓ ' : '草稿 · '}
                            {lec.title}
                          </button>
                        ))}
                      </div>

                      {activeLecture && (
                        <MicroLecturePlayer
                          lecture={activeLecture}
                          editable
                          teacherKey={teacherKey}
                          onTogglePublish={handleTogglePublish}
                        />
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
          </>
        )}
      </AnimatedModal>
      {qrTask && <QrProjectionModal task={qrTask} isDemoSandbox={demoSandbox} onClose={() => setQrTask(null)} />}
    </>
  )
}
