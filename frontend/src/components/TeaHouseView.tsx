import {
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { recordAchievementEvent } from '../utils/achievementStore'
import {
  decodeGameForgeCode,
  encodeGameForgeCode,
  loadForgedGames,
  type ForgedGameItem,
} from '../utils/gameForgeStore'
import { gameSfx } from '../utils/miniGameAudio'
import {
  TEAHOUSE_DISCIPLINES,
  TEAHOUSE_TOPICS,
  compressNoteImage,
  decodeTeaHouseCode,
  encodeTeaHouseCode,
  extractBilibiliBvid,
  formatFormulaToLatex,
  getDisciplineAccent,
  getDisciplineLabel,
  getTeaHouseHeatScore,
  getTopicLabel,
  isDirectPlayableVideoUrl,
  loadTeaHouseNickname,
  loadTeaHousePosts,
  mergeRemoteTeaHousePosts,
  microLectureToTeaHousePost,
  sanitizeSafeExternalUrl,
  saveTeaHouseNickname,
  saveTeaHousePosts,
  sortTeaHousePostsByHeat,
  type TeaHouseCategory,
  type TeaHouseCategoryFilter,
  type TeaHousePost,
  type TeaHouseTopic,
} from '../utils/teahouseStore'
import {
  deleteLocalVideoBlob,
  loadLocalVideoObjectUrl,
  saveLocalVideoBlob,
} from '../utils/teahouseVideoDb'
import { MathLatex } from './MathLatex'
import { MicroLecturePlayer } from './MicroLecturePlayer'

interface Props {
  versionNonce?: number
  onJumpToWorkshopSlot?: () => void
  onPlayForgedGame?: (game: ForgedGameItem) => void
  onEngagementChanged?: () => void
}

export function TeaHouseView({ versionNonce = 0, onJumpToWorkshopSlot, onPlayForgedGame, onEngagementChanged }: Props) {
  const [posts, setPosts] = useState<TeaHousePost[]>(() => loadTeaHousePosts())
  const [teacherPosts, setTeacherPosts] = useState<TeaHousePost[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<TeaHouseCategoryFilter>('all')

  const [showCompose, setShowCompose] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [lightboxImg, setLightboxImg] = useState<string | null>(null)
  const [expandedVideoId, setExpandedVideoId] = useState<string | null>(null)
  const [localVideoUrls, setLocalVideoUrls] = useState<Record<string, string>>({})
  const localVideoUrlsRef = useRef<Record<string, string>>({})
  const [toast, setToast] = useState<string | null>(null)

  // Compose Form State
  const [author, setAuthor] = useState(() => loadTeaHouseNickname() || '阿克西姆棋手')
  const [composeCategory, setComposeCategory] = useState<TeaHouseCategory>('guide')
  const [composeWorldId, setComposeWorldId] = useState<string>('axiom')
  const [topic, setTopic] = useState<Exclude<TeaHouseTopic, 'all'>>('derivative')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formula, setFormula] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [localVideoFile, setLocalVideoFile] = useState<File | null>(null)
  const [selectedGameId, setSelectedGameId] = useState<string>('')
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  // Import code state
  const [importCode, setImportCode] = useState('')
  const [importErr, setImportErr] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const videoFileRef = useRef<HTMLInputElement | null>(null)

  const myForgedGames = useMemo(() => loadForgedGames(), [showCompose])

  const triggerToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur))
    }, 2400)
  }

  // Graceful Background Sync:
  // 1) Aggregate existing backend `GET /api/teacher/videos` verified micro-lectures
  // 2) Sync Teammate B's upcoming `GET /api/teahouse/posts` (falls back silently on 404/offline)
  useEffect(() => {
    let mounted = true
    void api
      .getMicroLectures()
      .then((lectures) => {
        if (!mounted || !Array.isArray(lectures)) return
        const verified = lectures.filter((l) => l.teacherVerified)
        setTeacherPosts(verified.map(microLectureToTeaHousePost))
      })
      .catch(() => {
        // offline or backend unavailable — keep local curated videos cleanly
      })

    void api
      .getTeaHousePosts()
      .then((remote) => {
        if (!mounted || !Array.isArray(remote) || remote.length === 0) return
        setPosts((prev) => {
          const merged = mergeRemoteTeaHousePosts(prev, remote)
          saveTeaHousePosts(merged)
          return merged
        })
      })
      .catch(() => {
        // endpoint not yet deployed -> gracefully stay in local mode
      })

    return () => {
      mounted = false
    }
  }, [])

  // Sync local posts whenever parent notifies of cache reset or cross-modal publishing
  useEffect(() => {
    if (versionNonce === 0) return
    setPosts(loadTeaHousePosts())
  }, [versionNonce])

  // Load local IndexedDB video URL when a local short-video post is expanded
  useEffect(() => {
    if (!expandedVideoId) return
    const target = [...posts, ...teacherPosts].find((p) => p.id === expandedVideoId)
    if (!target?.localVideoId) return
    const vidKey = target.localVideoId
    if (localVideoUrlsRef.current[vidKey]) return
    let active = true
    void loadLocalVideoObjectUrl(vidKey).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url)
        return
      }
      const nextVal = url || 'MISSING'
      localVideoUrlsRef.current[vidKey] = nextVal
      setLocalVideoUrls((prev) => ({ ...prev, [vidKey]: nextVal }))
    })
    return () => {
      active = false
    }
  }, [expandedVideoId, posts, teacherPosts])

  // Revoke object URLs strictly on component unmount (NEVER while still active in state!)
  useEffect(() => {
    return () => {
      Object.values(localVideoUrlsRef.current).forEach((u) => {
        if (u && u.startsWith('blob:')) URL.revokeObjectURL(u)
      })
      localVideoUrlsRef.current = {}
    }
  }, [])

  const combinedPosts = useMemo(() => {
    // Merge teacher micro-lectures + local/remote posts, ALWAYS strictly sorted descending by (likes + bookmarks)!
    const seen = new Set(posts.map((p) => p.id))
    const merged = [...posts, ...teacherPosts.filter((tp) => !seen.has(tp.id))]
    return sortTeaHousePostsByHeat(merged)
  }, [posts, teacherPosts])

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return combinedPosts.filter((p) => {
      if (selectedDiscipline !== 'all' && p.worldId !== selectedDiscipline) return false
      if (categoryFilter === 'bookmarked' && !p.bookmarkedByMe) return false
      if (categoryFilter !== 'all' && categoryFilter !== 'bookmarked' && p.category !== categoryFilter) {
        return false
      }
      if (q) {
        const hay = `${p.title} ${p.content} ${p.author} ${getDisciplineLabel(p.worldId)} ${getTopicLabel(p.topic)} ${(p.tags || []).join(' ')} ${p.formula || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [combinedPosts, selectedDiscipline, categoryFilter, searchQuery])

  const liveFormulaLatex = useMemo(() => formatFormulaToLatex(formula), [formula])

  const updateLocalPosts = (next: TeaHousePost[]) => {
    const sorted = sortTeaHousePostsByHeat(next)
    setPosts(sorted)
    saveTeaHousePosts(sorted)
  }

  const handleToggleLike = (post: TeaHousePost) => {
    const nextLiked = !post.likedByMe
    if (post.id.startsWith('teacher-lec-')) {
      setTeacherPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, likedByMe: nextLiked, likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)) }
            : p,
        ),
      )
    } else {
      updateLocalPosts(
        posts.map((p) =>
          p.id === post.id
            ? { ...p, likedByMe: nextLiked, likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)) }
            : p,
        ),
      )
    }
    gameSfx.playTap(nextLiked ? 680 : 460)
    if (post.serverId) {
      void api.reactTeaHousePost(post.serverId, 'like', nextLiked).catch(() => undefined)
    }
  }

  const handleToggleBookmark = (post: TeaHousePost) => {
    const nextBook = !post.bookmarkedByMe
    let bookmarkedCount = 0
    if (post.id.startsWith('teacher-lec-')) {
      setTeacherPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, bookmarkedByMe: nextBook, bookmarks: Math.max(0, p.bookmarks + (nextBook ? 1 : -1)) }
            : p,
        ),
      )
      bookmarkedCount =
        posts.filter((p) => p.bookmarkedByMe).length +
        teacherPosts.filter((p) => (p.id === post.id ? nextBook : p.bookmarkedByMe)).length
    } else {
      const nextList = posts.map((p) =>
        p.id === post.id
          ? { ...p, bookmarkedByMe: nextBook, bookmarks: Math.max(0, p.bookmarks + (nextBook ? 1 : -1)) }
          : p,
      )
      updateLocalPosts(nextList)
      bookmarkedCount =
        nextList.filter((p) => p.bookmarkedByMe).length + teacherPosts.filter((p) => p.bookmarkedByMe).length
    }
    gameSfx.playTap(nextBook ? 740 : 440)
    recordAchievementEvent('teahouse_bookmarked', bookmarkedCount, 'set')
    onEngagementChanged?.()
    triggerToast(nextBook ? '⭐ 已加入「我的收藏」，热度排行已实时更新！' : '已取消收藏')
    if (post.serverId) {
      void api.reactTeaHousePost(post.serverId, 'bookmark', nextBook).catch(() => undefined)
    }
  }

  const handleDelete = (post: TeaHousePost) => {
    if (post.localVideoId) {
      const existingUrl = localVideoUrlsRef.current[post.localVideoId]
      if (existingUrl && existingUrl.startsWith('blob:')) {
        URL.revokeObjectURL(existingUrl)
      }
      delete localVideoUrlsRef.current[post.localVideoId]
      setLocalVideoUrls((prev) => {
        const next = { ...prev }
        delete next[post.localVideoId!]
        return next
      })
      void deleteLocalVideoBlob(post.localVideoId)
    }
    updateLocalPosts(posts.filter((p) => p.id !== post.id))
    triggerToast('已撤回这条分享')
  }

  const handleCopyShareCode = async (post: TeaHousePost) => {
    try {
      const code = post.gameCode || encodeTeaHouseCode(post)
      await navigator.clipboard.writeText(code)
      triggerToast(post.gameCode ? '已复制自制游戏口令 AXIOM-GAME！' : '已复制茶馆口令 AXIOM-TEA！')
    } catch {
      triggerToast('复制失败，请稍后重试')
    }
  }

  const handleSelectImage = async (file?: File) => {
    if (!file) return
    setUploadingImg(true)
    setFormErr(null)
    try {
      const compressed = await compressNoteImage(file)
      setImageDataUrl(compressed)
    } catch (e) {
      setFormErr(e instanceof Error ? e.message : '图片处理失败')
    } finally {
      setUploadingImg(false)
    }
  }

  const handleSubmitPost = async () => {
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    const cleanAuthor = author.trim() || '阿克西姆棋手'

    if (!cleanTitle) {
      setFormErr('请填写简明吸引人的标题')
      return
    }
    if (cleanContent.length < 6) {
      setFormErr('正文至少写 6 个字，方便同学看懂思路或视频亮点')
      return
    }

    let localVideoId: string | undefined
    const rawVideoUrl = videoUrl.trim()
    let cleanVideoUrl = sanitizeSafeExternalUrl(rawVideoUrl)
    let gameCode: string | undefined

    if (composeCategory === 'video') {
      if (rawVideoUrl && !cleanVideoUrl) {
        setFormErr('视频链接必须以 http:// 或 https:// 开头')
        return
      }
      if (!cleanVideoUrl && !localVideoFile) {
        setFormErr('请粘贴 B 站/公开课视频链接，或选择一个本地短视频文件（≤25MB）')
        return
      }
      if (localVideoFile) {
        try {
          localVideoId = `vid-${Date.now().toString(36)}`
          await saveLocalVideoBlob(localVideoId, localVideoFile)
        } catch (e) {
          setFormErr(e instanceof Error ? e.message : '保存本地视频失败')
          return
        }
      }
    }

    if (composeCategory === 'game') {
      const picked = myForgedGames.find((g) => g.id === selectedGameId) || myForgedGames[0]
      if (!picked) {
        setFormErr('你还没有在「万象游戏工坊」创作游戏，请先去工坊制作一款吧！')
        return
      }
      gameCode = encodeGameForgeCode(picked)
    }

    saveTeaHouseNickname(cleanAuthor)
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const newPost: TeaHousePost = {
      id: `user-${Date.now()}`,
      author: cleanAuthor.slice(0, 18),
      worldId: composeWorldId,
      topic: composeWorldId === 'axiom' ? topic : 'general',
      category: composeCategory,
      title: cleanTitle.slice(0, 50),
      content: cleanContent.slice(0, 500),
      formula: formula.trim() ? formula.trim().slice(0, 180) : undefined,
      imageDataUrl,
      videoUrl: cleanVideoUrl,
      videoBvid: extractBilibiliBvid(cleanVideoUrl),
      localVideoId,
      gameCode,
      tags: [getDisciplineLabel(composeWorldId), composeCategory === 'video' ? '高分视频' : composeCategory === 'game' ? '自制游戏' : '高分秘籍'],
      likes: 1,
      bookmarks: 1,
      likedByMe: true,
      bookmarkedByMe: true,
      createdAt: `今天 ${hh}:${mm}`,
      isMine: true,
    }

    updateLocalPosts([newPost, ...posts])
    recordAchievementEvent('teahouse_posted', 1)
    onEngagementChanged?.()
    gameSfx.playStepClear()

    // Best-effort sync to Teammate B's upcoming backend endpoint & persist returned serverId
    void api
      .createTeaHousePost({
        author: newPost.author,
        worldId: newPost.worldId,
        topic: newPost.topic,
        category: newPost.category,
        title: newPost.title,
        content: newPost.content,
        formula: newPost.formula,
        videoUrl: newPost.videoUrl,
        gameCode: newPost.gameCode,
        tags: newPost.tags,
      })
      .then((res) => {
        const srvId = String(res?.id || res?.postId || '')
        if (!srvId) return
        setPosts((prev) => {
          const updated = prev.map((p) => (p.id === newPost.id ? { ...p, serverId: srvId } : p))
          saveTeaHousePosts(updated)
          return updated
        })
      })
      .catch(() => undefined)

    setSelectedDiscipline('all')
    setCategoryFilter('all')
    setTitle('')
    setContent('')
    setFormula('')
    setVideoUrl('')
    setLocalVideoFile(null)
    setImageDataUrl(undefined)
    setFormErr(null)
    setShowCompose(false)
    triggerToast('✅ 已投递到弈理茶馆！按「点赞+收藏」实时热度排行')
  }

  const handleImportSubmit = () => {
    setImportErr(null)
    try {
      if (importCode.includes('AXIOM-GAME:')) {
        const g = decodeGameForgeCode(importCode)
        const nextPost: TeaHousePost = {
          id: `imp-g-${Date.now().toString(36)}`,
          author: '同校造物师',
          worldId: g.worldId,
          topic: 'general',
          category: 'game',
          title: `【导入自制游戏】${g.title}`,
          content: g.dslSpec.objective,
          gameCode: importCode.trim(),
          tags: [g.subject, '自制游戏'],
          likes: 1,
          bookmarks: 1,
          bookmarkedByMe: true,
          createdAt: '刚刚导入',
          isMine: true,
        }
        updateLocalPosts([nextPost, ...posts])
        setImportCode('')
        setShowImport(false)
        triggerToast(`已收入自制学科游戏「${g.title}」，点击即可开玩！`)
        return
      }
      const imported = decodeTeaHouseCode(importCode)
      updateLocalPosts([imported, ...posts])
      setImportCode('')
      setShowImport(false)
      triggerToast(`已收入「${imported.author}」的高分秘籍`)
    } catch (e) {
      setImportErr(e instanceof Error ? e.message : '口令解析失败')
    }
  }

  const handleLaunchGameFromPost = (post: TeaHousePost) => {
    if (!post.gameCode) return
    try {
      const game = decodeGameForgeCode(post.gameCode)
      if (onPlayForgedGame) {
        onPlayForgedGame(game)
      } else {
        onJumpToWorkshopSlot?.()
      }
    } catch {
      triggerToast('该游戏口令格式异常，无法启动试玩')
    }
  }

  return (
    <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      {toast && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap"
          style={{ background: 'var(--accent)' }}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Header Card: Search + 9-Discipline Filter + Category Tabs + Actions */}
      <div className="ui-surface rounded-[16px] p-3.5 md:p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Coffee className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="text-sm font-bold ui-text-primary">弈理茶馆 · 全科高分秘籍与视频</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-0.5"
                style={{ background: 'var(--relic-soft)', color: 'var(--relic)' }}
              >
                <Flame className="w-2.5 h-2.5" />
                按点赞+收藏降序
              </span>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5 leading-relaxed">
              搜索九大学科高分口诀、精选讲解视频与同学自制学习游戏；支持自由上传、点赞与收藏冲榜
            </p>
          </div>
        </div>

        {/* Real-time Keyword Search Bar */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 ui-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索学科、考点或视频，如：链式求导 / 酸碱滴定 / 显微镜 / 3Blue1Brown / 桁架..."
            className="w-full pl-8 pr-8 py-2 rounded-[11px] ui-input text-[16px] md:text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 ui-text-muted hover:ui-text-primary cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Category Tabs: 全部 / 高分秘籍 / 高分视频 / 自制游戏 / 我的收藏 */}
        <div
          className="p-0.5 rounded-[10px] grid grid-cols-5 border border-[var(--border-subtle)]"
          style={{ background: 'var(--bg-elevated)' }}
        >
          {(
            [
              { id: 'all' as const, label: '全部' },
              { id: 'guide' as const, label: '高分秘籍' },
              { id: 'video' as const, label: '高分视频' },
              { id: 'game' as const, label: '自制游戏' },
              { id: 'bookmarked' as const, label: '我的收藏' },
            ] as const
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`py-1.5 rounded-[8px] text-[10.5px] font-semibold transition cursor-pointer whitespace-nowrap ${
                categoryFilter === c.id ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* 9-Discipline Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {TEAHOUSE_DISCIPLINES.map((d) => {
            const active = selectedDiscipline === d.id
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDiscipline(d.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition border ${
                  active ? 'text-white border-transparent' : 'ui-text-secondary border-[var(--border-subtle)] hover:ui-text-primary'
                }`}
                style={active ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
              >
                {d.label}
              </button>
            )
          })}
        </div>

        {/* Upload & Import Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setFormErr(null)
              setShowCompose(true)
            }}
            className="py-2 px-3 rounded-[11px] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition shadow-xs"
            style={{ background: 'var(--accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>上传秘籍 / 视频 / 游戏</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportErr(null)
              setShowImport(true)
            }}
            className="py-2 px-3 rounded-[11px] text-xs font-semibold ui-text-primary border border-[var(--border-subtle)] flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>口令导入（秘籍/游戏）</span>
          </button>
        </div>
      </div>

      {/* Sorted Heat-Ranked Feed (strictly descending by likes + bookmarks!) */}
      {filteredPosts.length === 0 ? (
        <div className="ui-surface rounded-[16px] p-6 text-center space-y-2">
          <div className="text-xs font-semibold ui-text-primary">
            {categoryFilter === 'bookmarked' ? '你的收藏夹还是空的' : '未搜到匹配的高分秘籍或视频'}
          </div>
          <div className="text-[11px] ui-text-muted">
            {categoryFilter === 'bookmarked'
              ? '给好用的秘籍或视频点「收藏」，随时在这里一键速查'
              : '换个关键词试试，或亲自上传一条分享给全班！'}
          </div>
          <button
            type="button"
            onClick={() => {
              if (categoryFilter === 'bookmarked') setCategoryFilter('all')
              else setShowCompose(true)
            }}
            className="mt-1 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            {categoryFilter === 'bookmarked' ? '浏览全部热度榜' : '+ 上传首条分享'}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredPosts.map((post, rankIdx) => {
            const latex = formatFormulaToLatex(post.formula)
            const heat = getTeaHouseHeatScore(post)
            const discColor = getDisciplineAccent(post.worldId)
            const isVideoExpanded = expandedVideoId === post.id
            const localVidUrl = post.localVideoId ? localVideoUrls[post.localVideoId] : undefined

            return (
              <article key={post.id} className="ui-surface rounded-[15px] p-3.5 space-y-2.5">
                {/* Meta Row + Live Heat Score Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    {rankIdx < 3 && !searchQuery && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-black tabular-nums shrink-0"
                        style={{ background: 'var(--relic-soft)', color: 'var(--relic)' }}
                      >
                        TOP {rankIdx + 1}
                      </span>
                    )}
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
                      style={{ background: discColor }}
                    >
                      {getDisciplineLabel(post.worldId)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold ui-elevated ui-text-secondary shrink-0">
                      {post.category === 'video' ? '高分视频' : post.category === 'game' ? '自制游戏' : '高分秘籍'}
                    </span>
                    {post.verifiedTeacher && (
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 inline-flex items-center gap-0.5"
                        style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
                      >
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        教师核验
                      </span>
                    )}
                    {post.featured && !post.verifiedTeacher && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0 inline-flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5" />
                        精选
                      </span>
                    )}
                    <span className="text-[11px] font-medium ui-text-secondary truncate">{post.author}</span>
                  </div>

                  {/* Explicit Heat Formula Pill: 赞 X · 藏 Y · 热度 X+Y */}
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    赞 {post.likes} · 藏 {post.bookmarks} · 热度 {heat}
                  </span>
                </div>

                {/* Title & Body */}
                <div className="space-y-1">
                  <h3 className="text-[13px] font-bold ui-text-primary leading-snug">{post.title}</h3>
                  <p className="text-xs ui-text-secondary leading-relaxed whitespace-pre-wrap">{post.content}</p>
                </div>

                {/* KaTeX Formula Box */}
                {latex && (
                  <div
                    className="rounded-[10px] px-3 py-2 border border-[var(--border-subtle)] overflow-x-auto no-scrollbar"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <MathLatex latex={latex} className="text-xs ui-text-primary" />
                  </div>
                )}

                {/* Video Card Dual-Safe Preview (Bilibili BV Embed + External Open / Local IndexedDB / Teacher Lecture) */}
                {post.category === 'video' && (
                  <div
                    className="rounded-[12px] p-2.5 border border-[var(--border-subtle)] space-y-2"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold ui-text-primary flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5" style={{ color: discColor }} />
                        {post.videoBvid
                          ? `B 站精选视频 · ${post.videoBvid}`
                          : post.localVideoId
                            ? '本地上传高分短视频'
                            : post.teacherLecture
                              ? '课程核验微课视频'
                              : '高分外部精讲视频'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(post.videoBvid || post.localVideoId || post.teacherLecture || isDirectPlayableVideoUrl(post.videoUrl)) && (
                          <button
                            type="button"
                            onClick={() => setExpandedVideoId(isVideoExpanded ? null : post.id)}
                            className="h-7 px-2.5 rounded-[8px] ui-btn-accent text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            {isVideoExpanded ? '收起预览' : '站内预览'}
                          </button>
                        )}
                        {sanitizeSafeExternalUrl(post.videoUrl) && (
                          <a
                            href={sanitizeSafeExternalUrl(post.videoUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-7 px-2.5 rounded-[8px] ui-surface border border-[var(--border-subtle)] text-[10.5px] font-semibold ui-text-primary flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            外部打开
                          </a>
                        )}
                      </div>
                    </div>

                    {isVideoExpanded && post.videoBvid && (
                      <div className="w-full aspect-video rounded-[10px] overflow-hidden bg-black border border-white/10">
                        <iframe
                          title={post.title}
                          src={`https://player.bilibili.com/player.html?bvid=${encodeURIComponent(post.videoBvid)}&high_quality=1&danmaku=0`}
                          allowFullScreen
                          className="w-full h-full border-0 block"
                        />
                      </div>
                    )}

                    {isVideoExpanded && post.localVideoId && (
                      localVidUrl === 'MISSING' ? (
                        <div className="text-[11px] ui-text-muted py-2">
                          本地视频缓存已清理或不可用，可删除本帖后重新上传。
                        </div>
                      ) : localVidUrl ? (
                        <video
                          src={localVidUrl}
                          controls
                          playsInline
                          className="w-full max-h-60 rounded-[10px] bg-black"
                        />
                      ) : (
                        <div className="text-[11px] ui-text-muted py-2">正在从本机 IndexedDB 载入视频流...</div>
                      )
                    )}

                    {isVideoExpanded && !post.videoBvid && !post.localVideoId && !post.teacherLecture && isDirectPlayableVideoUrl(post.videoUrl) && (
                      <video
                        src={sanitizeSafeExternalUrl(post.videoUrl)}
                        controls
                        playsInline
                        className="w-full max-h-60 rounded-[10px] bg-black"
                      />
                    )}

                    {isVideoExpanded && post.teacherLecture && (
                      <MicroLecturePlayer lecture={post.teacherLecture} />
                    )}
                  </div>
                )}

                {/* Playable Student-Forged Game Card */}
                {post.category === 'game' && post.gameCode && (
                  <button
                    type="button"
                    onClick={() => handleLaunchGameFromPost(post)}
                    className="w-full py-2.5 px-3 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Gamepad2 className="w-4 h-4" />
                    <span>立即在「万象游戏工坊」试玩该自制学习游戏 →</span>
                  </button>
                )}

                {/* Handwritten Note Photo Thumbnail */}
                {post.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxImg(post.imageDataUrl || null)}
                    className="group relative block w-full max-w-[240px] rounded-[10px] overflow-hidden border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <img
                      src={post.imageDataUrl}
                      alt={`${post.title} 笔记配图`}
                      className="w-full max-h-36 object-cover group-hover:scale-[1.02] transition"
                    />
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[10px] text-white inline-flex items-center gap-1">
                      <ImageIcon className="w-2.5 h-2.5" />
                      查看大图
                    </span>
                  </button>
                )}

                {/* Action Footer: Like + Bookmark + Share Code */}
                <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)] gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                        post.likedByMe
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">点赞 {post.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(post)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                        post.bookmarkedByMe
                          ? 'bg-amber-500/18 text-amber-600 dark:text-amber-300'
                          : 'ui-elevated ui-text-secondary hover:ui-text-primary'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${post.bookmarkedByMe ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">收藏 {post.bookmarks}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyShareCode(post)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium ui-text-secondary hover:ui-text-primary inline-flex items-center gap-1 cursor-pointer transition"
                      style={{ background: 'var(--bg-elevated)' }}
                    >
                      <Copy className="w-3 h-3" />
                      <span>分享口令</span>
                    </button>

                    {post.isMine && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post)}
                        className="p-1.5 rounded-full ui-text-muted hover:text-rose-500 cursor-pointer transition"
                        aria-label="撤回分享"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Live Game Forge Entry Card (Upgraded from static "Coming Soon"!) */}
      <div
        className="rounded-[15px] p-3.5 border border-[var(--border-strong)] flex items-center justify-between gap-3"
        style={{ background: 'var(--bg-elevated)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold ui-text-primary">万象游戏工坊 · 已开放共创</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
              >
                双引擎可玩
              </span>
            </div>
            <p className="text-[11px] ui-text-muted truncate mt-0.5">
              一句话定制学科小游戏，支持自然语言微调与一键发布到茶馆互玩！
            </p>
          </div>
        </div>
        {onJumpToWorkshopSlot && (
          <button
            type="button"
            onClick={onJumpToWorkshopSlot}
            className="px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer ui-btn-accent"
          >
            去创作游戏
          </button>
        )}
      </div>

      {/* ================= Upload Modal (Guide / Video / Forged Game) ================= */}
      {showCompose && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCompose(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[20px] sm:rounded-[20px] ui-surface p-4 md:p-5 max-h-[88vh] overflow-y-auto no-scrollbar space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-bold ui-text-primary">上传高分秘籍 / 视频 / 自制游戏</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
                aria-label="关闭窗口"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formErr && (
              <div className="rounded-[10px] px-3 py-2 text-xs bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/25">
                {formErr}
              </div>
            )}

            {/* Category Selector */}
            <div
              className="p-0.5 rounded-[10px] grid grid-cols-3 border border-[var(--border-subtle)]"
              style={{ background: 'var(--bg-elevated)' }}
            >
              {(
                [
                  { id: 'guide' as const, label: '高分秘籍' },
                  { id: 'video' as const, label: '高分视频' },
                  { id: 'game' as const, label: '自制游戏' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setComposeCategory(c.id)}
                  className={`py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
                    composeCategory === c.id ? 'ui-pill-active' : 'ui-text-secondary'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">昵称</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                maxLength={18}
                placeholder="例如：计科23·阿白"
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">所属学科</label>
              <div className="flex flex-wrap gap-1.5">
                {TEAHOUSE_DISCIPLINES.filter((d) => d.id !== 'all').map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setComposeWorldId(d.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer border ${
                      composeWorldId === d.id
                        ? 'text-white border-transparent'
                        : 'ui-text-secondary border-[var(--border-subtle)]'
                    }`}
                    style={composeWorldId === d.id ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {composeWorldId === 'axiom' && composeCategory === 'guide' && (
              <div className="flex flex-wrap gap-1">
                {TEAHOUSE_TOPICS.filter((t) => t.id !== 'all').map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTopic(t.id as Exclude<TeaHouseTopic, 'all'>)}
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer border ${
                      topic === t.id ? 'text-white border-transparent' : 'ui-text-muted border-[var(--border-subtle)]'
                    }`}
                    style={topic === t.id ? { background: 'var(--accent)' } : { background: 'var(--bg-elevated)' }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">标题 *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={50}
                placeholder="一句话点出核心口诀、视频亮点或游戏玩法"
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">正文说明 *</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="写下你的避坑口诀、讲解推荐理由或攻略心得..."
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-input resize-none"
              />
            </div>

            {composeCategory === 'video' && (
              <div className="space-y-2 rounded-[12px] ui-elevated p-3 border border-[var(--border-subtle)]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold ui-text-secondary">
                    B 站 / 公开课视频链接（含 BV 号自动开启站内预览）
                  </span>
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="例如 https://www.bilibili.com/video/BV1qW411N7FU"
                    className="w-full rounded-[9px] px-2.5 py-1.5 text-xs font-mono ui-input"
                  />
                </label>

                <div className="text-[10.5px] ui-text-muted text-center">—— 或上传本地讲解短视频（≤25MB，存本机 IndexedDB） ——</div>
                <input
                  ref={videoFileRef}
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  className="hidden"
                  onChange={(e) => {
                    setLocalVideoFile(e.target.files?.[0] || null)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => videoFileRef.current?.click()}
                  className="w-full py-2 px-3 rounded-[9px] border border-dashed border-[var(--border-strong)] text-xs ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">
                    {localVideoFile
                      ? `已选：${localVideoFile.name} (${(localVideoFile.size / 1024 / 1024).toFixed(1)} MB)`
                      : '选择本地 MP4 / WebM 短视频'}
                  </span>
                </button>
              </div>
            )}

            {composeCategory === 'game' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold ui-text-secondary">选择我创作的工坊游戏</label>
                {myForgedGames.length === 0 ? (
                  <div className="rounded-[10px] ui-elevated p-3 text-[11px] ui-text-muted">
                    暂无自制游戏，请先在顶部「工坊」制作一款学科小游戏后再投递！
                  </div>
                ) : (
                  <select
                    value={selectedGameId || myForgedGames[0].id}
                    onChange={(e) => setSelectedGameId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
                  >
                    {myForgedGames.map((g) => (
                      <option key={g.id} value={g.id}>
                        [{g.subject}] {g.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {composeCategory === 'guide' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold ui-text-secondary">
                    核心公式（可选 · 支持 2xcos(x^2) 或 LaTeX）
                  </label>
                  <input
                    type="text"
                    value={formula}
                    onChange={(e) => setFormula(e.target.value)}
                    maxLength={180}
                    placeholder="如：c = c_0 * (V_2 - V_1) / V"
                    className="w-full rounded-[10px] px-3 py-2 text-xs font-mono ui-input"
                  />
                  {liveFormulaLatex && (
                    <div className="rounded-[10px] px-3 py-2 ui-elevated overflow-x-auto no-scrollbar">
                      <MathLatex latex={liveFormulaLatex} className="text-xs ui-text-primary" />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold ui-text-secondary">笔记配图（可选）</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleSelectImage(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  {imageDataUrl ? (
                    <div className="relative inline-block rounded-[10px] overflow-hidden border border-[var(--border-subtle)]">
                      <img src={imageDataUrl} alt="笔记预览" className="max-h-28 object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageDataUrl(undefined)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingImg}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-2 px-3 rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs ui-text-secondary flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span>{uploadingImg ? '正在压缩...' : '添加手写笔记配图'}</span>
                    </button>
                  )}
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="px-3.5 py-2 rounded-[10px] text-xs font-medium ui-text-secondary border border-[var(--border-subtle)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitPost()}
                className="px-4 py-2 rounded-[10px] text-xs font-semibold text-white cursor-pointer shadow-xs"
                style={{ background: 'var(--accent)' }}
              >
                发布到弈理茶馆
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= Import Share-Code Modal (AXIOM-TEA / AXIOM-GAME) ================= */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowImport(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[20px] sm:rounded-[20px] ui-surface p-4 md:p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold ui-text-primary">粘贴茶馆口令或自制游戏口令</h3>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] ui-text-muted">
              支持以 <code className="font-mono">AXIOM-TEA:</code>（高分秘籍/视频）或 <code className="font-mono">AXIOM-GAME:</code>（自制游戏）开头的口令。
            </p>
            {importErr && (
              <div className="rounded-[10px] px-3 py-2 text-xs bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/25">
                {importErr}
              </div>
            )}
            <textarea
              value={importCode}
              onChange={(e) => setImportCode(e.target.value)}
              rows={3}
              placeholder="在此粘贴 AXIOM-TEA:... 或 AXIOM-GAME:..."
              className="w-full rounded-[10px] px-3 py-2 text-xs font-mono ui-input resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="px-3.5 py-2 rounded-[10px] text-xs font-medium ui-text-secondary border border-[var(--border-subtle)] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                className="px-4 py-2 rounded-[10px] text-xs font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                立即导入茶馆
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <img
            src={lightboxImg}
            alt="笔记大图"
            className="max-w-full max-h-[85vh] rounded-[12px] shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
