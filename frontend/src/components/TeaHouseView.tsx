import {
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Play,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api, resolveApiUrl } from '../api'
import { teaVideoLink } from '../utils/teaVideo'
import { markLecture } from '../utils/teahouseStore'
import { recordAchievementEvent } from '../utils/achievementStore'
import {
  captureVideoElementFrame,
  compressCoverImageFile,
  getDomainBackdropUrl,
  synthesizeGameCoverCanvas,
  synthesizeVideoCardCover,
} from '../utils/coverCapture'
import {
  compileDeterministicGame,
  decodeGameForgeCode,
  encodeGameForgeCode,
  loadForgedGames,
  saveForgedGame,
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
import { AnimatedModal } from './AnimatedModal'
import { CanvasDslPlayer } from './gameforge/CanvasDslPlayer'
import { MathLatex } from './MathLatex'
import { MicroLecturePlayer } from './MicroLecturePlayer'

interface Props {
  versionNonce?: number
  onJumpToWorkshopSlot?: () => void
  onPlayForgedGame?: (game: ForgedGameItem) => void
  onEngagementChanged?: () => void
}

function scrollPlayerIntoView(node: HTMLDivElement | null) {
  if (!node) return
  const id = requestAnimationFrame(() => node.scrollIntoView({ block: 'center' }))
  return () => cancelAnimationFrame(id)
}

function formatTimeSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function TeaHouseView({
  versionNonce = 0,
  onJumpToWorkshopSlot,
  onPlayForgedGame,
  onEngagementChanged,
}: Props) {
  const [posts, setPosts] = useState<TeaHousePost[]>(() => loadTeaHousePosts())
  const [teacherPosts, setTeacherPosts] = useState<TeaHousePost[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<TeaHouseCategoryFilter>('all')

  const [showCompose, setShowCompose] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [detailPost, setDetailPost] = useState<TeaHousePost | null>(null)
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
  const [composeVideoPreviewUrl, setComposeVideoPreviewUrl] = useState<string | null>(null)
  const [videoDuration, setVideoDuration] = useState(0)
  const [videoCurrentTime, setVideoCurrentTime] = useState(0)
  const [selectedGameId, setSelectedGameId] = useState<string>('')
  const [showGameCaptureStage, setShowGameCaptureStage] = useState(false)
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(undefined)
  const [coverOrigin, setCoverOrigin] = useState<'none' | 'auto' | 'manual'>('none')
  const [videoPreviewErr, setVideoPreviewErr] = useState<string | null>(null)
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  // Import code state
  const [importCode, setImportCode] = useState('')
  const [importErr, setImportErr] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const coverFileInputRef = useRef<HTMLInputElement | null>(null)
  const videoFileRef = useRef<HTMLInputElement | null>(null)
  const captureVideoRef = useRef<HTMLVideoElement | null>(null)
  const gameCanvasCaptureRef = useRef<(() => string | null) | null>(null)
  const autoCapturedForFileRef = useRef<string>('')
  const pendingAutoSeekRef = useRef<boolean>(false)
  const toastTimerRef = useRef<number | null>(null)

  const [gameLibNonce, setGameLibNonce] = useState(0)
  const myForgedGames = useMemo(() => {
    void gameLibNonce
    return loadForgedGames()
  }, [showCompose, gameLibNonce])
  const selectedForgedGame = useMemo(() => {
    if (myForgedGames.length === 0) return null
    return myForgedGames.find((g) => g.id === selectedGameId) || myForgedGames[0]
  }, [myForgedGames, selectedGameId])

  const triggerToast = (msg: string) => {
    setToast(msg)
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null
      setToast(null)
    }, 2600)
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Create & safely revoke temporary preview object URL for the compose modal's local video file
  useEffect(() => {
    setVideoPreviewErr(null)
    pendingAutoSeekRef.current = false
    if (!localVideoFile) {
      setComposeVideoPreviewUrl(null)
      setVideoDuration(0)
      setVideoCurrentTime(0)
      autoCapturedForFileRef.current = ''
      // Clear stale auto-captured thumbnail when the user removes the local video (preserve manual uploads)
      setCoverOrigin((prevOrigin) => {
        if (prevOrigin === 'auto') {
          setCoverDataUrl(undefined)
          return 'none'
        }
        return prevOrigin
      })
      return
    }
    const url = URL.createObjectURL(localVideoFile)
    setComposeVideoPreviewUrl(url)
    setVideoDuration(0)
    setVideoCurrentTime(0)
    autoCapturedForFileRef.current = ''
    setCoverOrigin((prevOrigin) => {
      if (prevOrigin !== 'manual') {
        setCoverDataUrl(undefined)
        return 'none'
      }
      return prevOrigin
    })
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [localVideoFile])

  // Auto-populate default cover & title when selecting a game in Compose -> Game
  useEffect(() => {
    if (!showCompose || composeCategory !== 'game' || !selectedForgedGame) return
    setComposeWorldId(selectedForgedGame.worldId)
    setTitle((prev) => (prev.trim() ? prev : selectedForgedGame.title.replace(/^《|》$/g, '')))
    setCoverDataUrl((prev) =>
      prev || selectedForgedGame.coverDataUrl || synthesizeGameCoverCanvas(selectedForgedGame),
    )
  }, [showCompose, composeCategory, selectedForgedGame])

  // Graceful Background Sync:
  // 1) Aggregate existing backend `GET /api/teacher/videos` verified micro-lectures
  // 2) Sync `GET /api/teahouse/posts` (falls back silently on 404/offline)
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

    let syncing = false
    const syncPosts = async () => {
      if (syncing || document.hidden) return
      syncing = true
      try {
        const remote = await api.getTeaHousePosts()
        if (!mounted || !Array.isArray(remote) || !remote.length) return
        setPosts((prev) => {
          const merged = mergeRemoteTeaHousePosts(prev, remote)
          saveTeaHousePosts(merged)
          return merged
        })
      } catch {
        // Local drafts and cached posts stay available offline.
      } finally {
        syncing = false
      }
    }
    void syncPosts()
    const timer = window.setInterval(syncPosts, 15000)
    document.addEventListener('visibilitychange', syncPosts)
    return () => {
      mounted = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', syncPosts)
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
    const seen = new Set(posts.map((p) => p.id))
    const merged = [...posts, ...teacherPosts.filter((tp) => !seen.has(tp.id))]
    return sortTeaHousePostsByHeat(merged)
  }, [posts, teacherPosts])

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return combinedPosts.filter((p) => {
      if (selectedDiscipline !== 'all' && p.worldId !== selectedDiscipline) return false
      if (categoryFilter === 'bookmarked' && !p.bookmarkedByMe) return false
      if (categoryFilter === 'liked' && !p.likedByMe) return false
      if (categoryFilter !== 'all' && categoryFilter !== 'liked' && categoryFilter !== 'bookmarked' && p.category !== categoryFilter) {
        return false
      }
      if (q) {
        const hay = `${p.title} ${p.content} ${p.author} ${getDisciplineLabel(p.worldId)} ${getTopicLabel(p.topic)} ${(p.tags || []).join(' ')} ${p.formula || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [combinedPosts, selectedDiscipline, categoryFilter, searchQuery])

  const personal = categoryFilter === 'liked' || categoryFilter === 'bookmarked'
  const liveFormulaLatex = useMemo(() => formatFormulaToLatex(formula), [formula])
  const directRemoteVideoPreviewUrl = useMemo(() => {
    if (composeVideoPreviewUrl) return composeVideoPreviewUrl
    const safe = sanitizeSafeExternalUrl(videoUrl)
    return safe && isDirectPlayableVideoUrl(safe) ? safe : null
  }, [composeVideoPreviewUrl, videoUrl])

  // Clear stale video preview error / duration when the direct video URL changes
  useEffect(() => {
    setVideoPreviewErr(null)
    setVideoDuration(0)
    setVideoCurrentTime(0)
    pendingAutoSeekRef.current = false
  }, [directRemoteVideoPreviewUrl])

  const updateLocalPosts = (next: TeaHousePost[]) => {
    const sorted = sortTeaHousePostsByHeat(next)
    setPosts(sorted)
    saveTeaHousePosts(sorted)
  }

  const handleToggleLike = (post: TeaHousePost) => {
    const nextLiked = !post.likedByMe
    if (post.teacherLecture) markLecture(post.id, 'likedByMe', nextLiked)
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
    if (detailPost?.id === post.id) {
      setDetailPost({
        ...post,
        likedByMe: nextLiked,
        likes: Math.max(0, post.likes + (nextLiked ? 1 : -1)),
      })
    }
    gameSfx.playTap(nextLiked ? 680 : 460)
    if (post.serverId) {
      void api.reactTeaHousePost(post.serverId, 'like', nextLiked).catch(() => undefined)
    }
  }

  const handleToggleBookmark = (post: TeaHousePost) => {
    const nextBook = !post.bookmarkedByMe
    if (post.teacherLecture) markLecture(post.id, 'bookmarkedByMe', nextBook)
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
    if (detailPost?.id === post.id) {
      setDetailPost({
        ...post,
        bookmarkedByMe: nextBook,
        bookmarks: Math.max(0, post.bookmarks + (nextBook ? 1 : -1)),
      })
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
    if (detailPost?.id === post.id) setDetailPost(null)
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

  const handleSelectCoverFile = async (file?: File) => {
    if (!file) return
    setUploadingCover(true)
    setFormErr(null)
    try {
      const compressed = await compressCoverImageFile(file)
      setCoverDataUrl(compressed)
      setCoverOrigin('manual')
      gameSfx.playTap(660)
      triggerToast('✅ 已上传并裁剪 16:9 高清封面！')
    } catch (e) {
      setFormErr(e instanceof Error ? e.message : '封面处理失败')
    } finally {
      setUploadingCover(false)
    }
  }

  const handleCaptureVideoFrameNow = (silent = false): boolean => {
    const vid = captureVideoRef.current
    if (!vid) {
      if (!silent) setFormErr('请先选择一个本地视频或可直连的 MP4 视频链接')
      return false
    }
    try {
      const shot = captureVideoElementFrame(vid)
      setCoverDataUrl(shot)
      setCoverOrigin(silent ? 'auto' : 'manual')
      setFormErr(null)
      if (!silent) {
        gameSfx.playTap(720)
        triggerToast(`📸 已截取 ${formatTimeSec(vid.currentTime)} 视频画面作为封面！`)
      }
      return true
    } catch (e) {
      if (!silent) {
        setFormErr(e instanceof Error ? e.message : '截取视频帧失败')
      }
      return false
    }
  }

  const handleCaptureGameFrameNow = () => {
    const liveShot = gameCanvasCaptureRef.current?.()
    if (liveShot) {
      setCoverDataUrl(liveShot)
      setCoverOrigin('manual')
      setFormErr(null)
      gameSfx.playTap(720)
      triggerToast('📸 已截取当前实时游戏画布作为封面！')
      return
    }
    if (selectedForgedGame) {
      const synthesized = synthesizeGameCoverCanvas(
        selectedForgedGame,
        title.trim() || selectedForgedGame.title,
      )
      if (synthesized) {
        setCoverDataUrl(synthesized)
        setCoverOrigin('manual')
        setFormErr(null)
        gameSfx.playTap(640)
        triggerToast('✨ 已合成游戏实景封面（点击「展开实时试玩取景」可任意截取动态画面）')
      }
    }
  }

  const handleGenerateVideoPoster = () => {
    const poster = synthesizeVideoCardCover({
      title: title.trim() || '高分精讲视频',
      worldId: composeWorldId,
      videoBvid: extractBilibiliBvid(videoUrl),
      subtitle: content.trim(),
    })
    if (poster) {
      setCoverDataUrl(poster)
      setCoverOrigin('manual')
      setFormErr(null)
      gameSfx.playTap(640)
      triggerToast('✨ 已生成 16:9 学科片头封面！')
    }
  }

  const handleSubmitPost = async () => {
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    const cleanAuthor = author.trim() || '阿克西姆棋手'

    if (!cleanTitle) {
      setFormErr(
        composeCategory === 'video'
          ? '请填写视频标题'
          : composeCategory === 'game'
            ? '请填写游戏标题'
            : '请填写简明吸引人的标题',
      )
      return
    }
    if (cleanContent.length < 6) {
      setFormErr('正文至少写 6 个字，方便同学看懂思路、视频亮点或游戏玩法')
      return
    }

    let localVideoId: string | undefined
    const rawVideoUrl = teaVideoLink(videoUrl)
    const cleanVideoUrl = sanitizeSafeExternalUrl(rawVideoUrl)
    let gameCode: string | undefined
    let resolvedCover = coverDataUrl

    if (composeCategory === 'video') {
      if (rawVideoUrl && !cleanVideoUrl) {
        setFormErr('视频链接必须以 http:// 或 https:// 开头')
        return
      }
      if (!cleanVideoUrl && !localVideoFile) {
        setFormErr('请选择一个本地原创 MP4 / WebM 短视频（≤25MB），或填写已授权的视频直链')
        return
      }
      if (!resolvedCover) {
        // Attempt last-second video frame capture if preview is loaded, otherwise generate clean cover
        if (captureVideoRef.current && captureVideoRef.current.readyState >= 2) {
          try {
            resolvedCover = captureVideoElementFrame(captureVideoRef.current)
          } catch {
            resolvedCover = synthesizeVideoCardCover({
              title: cleanTitle,
              worldId: composeWorldId,
              videoBvid: extractBilibiliBvid(cleanVideoUrl),
              subtitle: cleanContent,
            })
          }
        } else {
          setFormErr('请为视频上传自定义封面、从视频画面截取一帧，或点击「生成片头封面」')
          return
        }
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
      const picked = selectedForgedGame
      if (!picked) {
        setFormErr('你还没有在「万象游戏工坊」创作游戏，请先去工坊制作一款吧！')
        return
      }
      gameCode = encodeGameForgeCode(picked)
      if (!resolvedCover) {
        resolvedCover =
          gameCanvasCaptureRef.current?.() ||
          picked.coverDataUrl ||
          synthesizeGameCoverCanvas(picked, cleanTitle)
      }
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
      coverDataUrl: resolvedCover || undefined,
      videoUrl: cleanVideoUrl,
      videoBvid: extractBilibiliBvid(cleanVideoUrl),
      localVideoId,
      gameCode,
      tags: [
        getDisciplineLabel(composeWorldId),
        composeCategory === 'video' ? '高分视频' : composeCategory === 'game' ? '自制游戏' : '高分秘籍',
      ],
      likes: 0,
      bookmarks: 0,
      likedByMe: false,
      bookmarkedByMe: false,
      createdAt: `今天 ${hh}:${mm}`,
      isMine: true,
    }

    updateLocalPosts([newPost, ...posts])
    recordAchievementEvent('teahouse_posted', 1)
    onEngagementChanged?.()
    gameSfx.playStepClear()

    // IndexedDB-only videos cannot be played on a second device.
    if (!newPost.localVideoId || newPost.videoUrl) void api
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
    setCoverDataUrl(undefined)
    setCoverOrigin('none')
    setVideoPreviewErr(null)
    setImageDataUrl(undefined)
    setShowGameCaptureStage(false)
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
          title: g.title.replace(/^《|》$/g, ''),
          content: g.dslSpec.objective,
          coverDataUrl: g.coverDataUrl || synthesizeGameCoverCanvas(g),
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
        triggerToast(`已收入自制学科游戏「${g.title}」，点击封面即可开玩！`)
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

  const getMediaCoverSrc = (post: TeaHousePost): string => {
    return post.coverDataUrl || post.imageDataUrl || getDomainBackdropUrl(post.worldId)
  }

  const hasOpenModal = showCompose || showImport || Boolean(detailPost) || Boolean(lightboxImg)
  const toastStartsWithBadge = Boolean(toast && /^[✅📸✨⭐]/.test(toast.trim()))
  const toastPortalNode = toast ? (
    <div
      role="status"
      aria-live="polite"
      className={
        hasOpenModal
          ? 'fixed top-[calc(8px_+_env(safe-area-inset-top,0px))] md:top-2.5 inset-x-3 md:inset-x-4 z-[115] flex justify-center pointer-events-none'
          : 'fixed bottom-[calc(86px_+_env(safe-area-inset-bottom,0px))] inset-x-3 md:inset-x-auto md:bottom-5 md:left-5 z-[115] flex justify-center md:justify-start pointer-events-none'
      }
    >
      <div
        className="pointer-events-auto max-w-full md:max-w-[420px] px-3.5 py-2 rounded-full text-xs font-bold text-[#04161c] shadow-[0_12px_32px_rgba(34,211,238,0.35)] flex items-center gap-1.5 border border-cyan-200/40"
        style={{ background: 'linear-gradient(135deg, #3fe0ee 0%, #e6c36a 100%)' }}
      >
        {!toastStartsWithBadge && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} />}
        <span className="truncate">{toast}</span>
      </div>
    </div>
  ) : null

  return (
    <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pb-3">
      {toastPortalNode && (typeof document !== 'undefined' ? createPortal(toastPortalNode, document.body) : toastPortalNode)}

      <nav className="sticky top-0 z-20 grid grid-cols-3 p-1 gap-1 ui-surface rounded-xl shadow-sm" aria-label="茶馆个人列表">
        {(['all', 'liked', 'bookmarked'] as const).map(tab => {
          const active = tab === 'all' ? !personal : categoryFilter === tab
          const Icon = tab === 'liked' ? Heart : tab === 'bookmarked' ? Bookmark : Flame
          const label = tab === 'liked' ? '我的点赞' : tab === 'bookmarked' ? '我的收藏' : '热度榜'
          const count = combinedPosts.filter(item => tab === 'liked' ? item.likedByMe : item.bookmarkedByMe).length
          return (
            <button key={tab} type="button" aria-label={label} aria-pressed={active}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold ${active ? 'ui-pill-active' : 'ui-text-secondary'}`}
              onClick={e => {
                setSelectedDiscipline('all')
                setSearchQuery('')
                setCategoryFilter(tab)
                setExpandedVideoId(null)
                e.currentTarget.closest('nav')?.parentElement?.scrollTo({ top: 0 })
              }}>
              <Icon size={14}/>{label}{tab !== 'all' && <span className="tabular-nums">{count}</span>}
            </button>
          )
        })}
      </nav>
      {/* Decluttered Obsidian TeaHouse Control Header */}
      <div className="codex-page p-4 space-y-3">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Coffee className="w-4 h-4 shrink-0 text-[#e6c36a]" />
              <h2 className="text-[15px] font-bold font-display ui-text-primary">弈理茶馆</h2>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-0.5 border"
                style={{
                  background: 'var(--relic-soft)',
                  borderColor: 'rgba(230, 195, 106, 0.35)',
                  color: 'var(--relic)',
                }}
              >
                <Flame className="w-2.5 h-2.5" />
                热度排行
              </span>
            </div>
            <p className="text-[11px] ui-text-muted mt-0.5">
              全科高分口诀、公开课检索索引与自制学科小游戏
            </p>
            <div
              className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px]"
              style={{
                background: 'var(--semantic-warn-soft)',
                borderColor: 'var(--border-strong)',
                color: 'var(--semantic-warn)',
              }}
            >
              <span>合规声明：内置帖子与互动数为脱敏合成演示数据；外部课程仅提供公开检索跳转，版权归原平台及作者所有。</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setImportErr(null)
                setShowImport(true)
              }}
              className="h-8 px-2.5 rounded-[10px] ui-elevated border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[11px] font-semibold ui-text-primary flex items-center gap-1 cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>口令导入</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormErr(null)
                setShowCompose(true)
              }}
              className="h-8 px-3 rounded-[10px] ui-btn-accent text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>发布作品</span>
            </button>
          </div>
        </div>

        {/* Unified Search + Category Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="relative md:col-span-5">
            <Search className="w-3.5 h-3.5 ui-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              role="searchbox"
              aria-label="搜学科、考点、视频或游戏"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜学科、考点、视频或游戏..."
              className="w-full pl-8 pr-8 py-1.5 rounded-[10px] ui-input text-[15px] md:text-xs"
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

          <div
            className="md:col-span-7 p-0.5 rounded-[10px] grid grid-cols-4 border border-[var(--border-subtle)]"
            style={{ background: 'var(--bg-elevated)' }}
          >
            {(
              [
                { id: 'all' as const, label: '全部' },
                { id: 'guide' as const, label: '秘籍' },
                { id: 'video' as const, label: '视频' },
                { id: 'game' as const, label: '游戏' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryFilter(c.id)}
                className={`py-1.5 rounded-[8px] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  categoryFilter === c.id ? 'ui-pill-active' : 'ui-text-secondary hover:ui-text-primary'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean 9-Discipline Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {TEAHOUSE_DISCIPLINES.map((d) => {
            const active = selectedDiscipline === d.id
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDiscipline(d.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition border ${
                  active
                    ? 'text-white border-transparent shadow-sm'
                    : 'ui-text-secondary border-[var(--border-subtle)] hover:ui-text-primary'
                }`}
                style={active ? { background: d.accent } : { background: 'var(--bg-elevated)' }}
              >
                {d.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Sorted Heat-Ranked Feed */}
      {filteredPosts.length === 0 ? (
        <div className="ui-surface rounded-[16px] p-8 text-center space-y-2.5">
          <div className="text-sm font-bold font-display ui-text-primary">
            {categoryFilter === 'liked' ? '还没有符合条件的点赞' : categoryFilter === 'bookmarked' ? '还没有符合条件的收藏' : '未搜到匹配的高分秘籍、视频或游戏'}
          </div>
          <div className="text-xs ui-text-muted">
            {categoryFilter === 'liked' ? '点亮作品下方的爱心，就能在这里找到它。' : categoryFilter === 'bookmarked'
              ? '给好用的秘籍、视频或自制游戏点「收藏」，随时在这里一键速查'
              : '换个关键词试试，或亲自上传一条带封面的视频/游戏作品！'}
          </div>
          <button
            type="button"
            onClick={() => {
              if (personal) { setCategoryFilter('all'); setSearchQuery(''); setSelectedDiscipline('all') }
              else setShowCompose(true)
            }}
            className="mt-1 px-4 py-2 rounded-full text-xs font-bold ui-btn-accent cursor-pointer"
          >
            {personal ? '浏览全部热度榜' : '+ 上传首条作品'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
          {filteredPosts.map((post, rankIdx) => {
            const latex = formatFormulaToLatex(post.formula)
            const heat = getTeaHouseHeatScore(post)
            const discColor = getDisciplineAccent(post.worldId)
            const isVideoExpanded = expandedVideoId === post.id
            const localVidUrl = post.localVideoId ? localVideoUrls[post.localVideoId] : undefined
            const isDirectVideo = isDirectPlayableVideoUrl(post.videoUrl)
            const isMediaPost = post.category === 'video' || post.category === 'game'
            const mediaCover = getMediaCoverSrc(post)

            return (
              <article
                key={post.id}
                className={`ui-surface rounded-[18px] overflow-hidden transition hover:border-[var(--border-strong)] ${
                  isVideoExpanded ? 'md:col-span-2' : ''
                }`}
              >
                {/* True Uncropped 16:9 Cover Hero for Video & Game Posts */}
                {isMediaPost && !isVideoExpanded && (
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#040912] group">
                    <img
                      src={mediaCover}
                      alt={post.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(4,9,18,0.48) 0%, rgba(4,9,18,0.16) 40%, rgba(6,13,23,0.94) 100%)',
                      }}
                    />

                    {/* Top-Left Clean Pill Cluster */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                      {rankIdx < 3 && !searchQuery && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums bg-[#e6c36a] text-[#111318] shadow">
                          TOP {rankIdx + 1}
                        </span>
                      )}
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-sm"
                        style={{ background: discColor }}
                      >
                        {getDisciplineLabel(post.worldId)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/65 backdrop-blur-md text-slate-100 border border-white/15 inline-flex items-center gap-1">
                        {post.category === 'video' ? (
                          <>
                            <Video className="w-3 h-3 text-[#3fe0ee]" />
                            高分视频
                          </>
                        ) : (
                          <>
                            <Gamepad2 className="w-3 h-3 text-[#e6c36a]" />
                            自制游戏
                          </>
                        )}
                      </span>
                      {post.verifiedTeacher && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 inline-flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          教师核验
                        </span>
                      )}
                    </div>

                    {/* Top-Right Heat Score Pill */}
                    <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-black/65 backdrop-blur-md border border-[#e6c36a]/35 text-[#fef08a]">
                      热度 {heat}
                    </span>

                    {/* Center Play / Launch Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (post.category === 'game' && post.gameCode) {
                          handleLaunchGameFromPost(post)
                        } else if (post.category === 'video') {
                          setExpandedVideoId(post.id)
                        } else {
                          setDetailPost(post)
                        }
                      }}
                      className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-13 h-13 rounded-full flex items-center justify-center border-2 border-[#e6c36a]/80 bg-[#060d17]/75 backdrop-blur-md text-[#fef08a] shadow-[0_0_28px_rgba(34,211,238,0.4)] hover:scale-110 active:scale-95 transition cursor-pointer"
                      aria-label={post.category === 'game' ? `试玩 ${post.title}` : `播放 ${post.title}`}
                    >
                      {post.category === 'game' ? (
                        <Gamepad2 className="w-6 h-6 text-[#3fe0ee]" />
                      ) : (
                        <Play className="w-6 h-6 ml-0.5 fill-current" />
                      )}
                    </button>

                    {/* Bottom Cover Title & Author Overlay */}
                    <div className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-6 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-bold font-display text-white leading-snug line-clamp-1 drop-shadow">
                          {post.title}
                        </h3>
                        <div className="text-[10.5px] text-slate-300 mt-0.5 flex items-center gap-1.5">
                          <span>{post.author}</span>
                          <span>·</span>
                          <span>{post.createdAt}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailPost(post)}
                        className="h-7 px-2.5 rounded-full bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/15 text-[10.5px] font-semibold text-white flex items-center gap-1 shrink-0 cursor-pointer transition"
                      >
                        <Eye className="w-3 h-3 text-[#3fe0ee]" />
                        详情
                      </button>
                    </div>
                  </div>
                )}

                {/* Card Body */}
                <div className="p-3.5 md:p-4 space-y-2.5">
                  {/* Standard Meta Row (for text Guides or expanded Videos) */}
                  {(!isMediaPost || isVideoExpanded) && (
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
                        <span className="text-[11px] font-medium ui-text-muted truncate">
                          {post.author} · {post.createdAt}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          热度 {heat}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDetailPost(post)}
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold ui-elevated ui-text-secondary hover:ui-text-primary cursor-pointer transition"
                        >
                          详情
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Guide Title & Body OR Concise Media Description */}
                  {!isMediaPost || isVideoExpanded ? (
                    <div className="space-y-1">
                      <h3 className="text-[14px] font-bold font-display ui-text-primary leading-snug">
                        {post.title}
                      </h3>
                      <p className="text-xs ui-text-secondary leading-relaxed whitespace-pre-wrap">
                        {post.content}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs ui-text-secondary leading-relaxed line-clamp-2">{post.content}</p>
                  )}

                  {/* KaTeX Formula Stage */}
                  {latex && (
                    <div className="formula-stage rounded-[11px] px-3 py-2 overflow-x-auto no-scrollbar">
                      <MathLatex latex={latex} className="text-xs ui-text-primary" />
                    </div>
                  )}

                  {/* Expanded Inline Video Player */}
                  {post.category === 'video' && isVideoExpanded && (
                    <div
                      ref={scrollPlayerIntoView}
                      className="rounded-[13px] p-2.5 border border-[var(--border-subtle)] space-y-2"
                      style={{ background: 'var(--bg-elevated)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold ui-text-primary flex items-center gap-1.5">
                          <Video className="w-3.5 h-3.5" style={{ color: discColor }} />
                          {post.localVideoId
                            ? '本地上传原创短视频'
                            : post.teacherLecture
                              ? '知汐原创微课播放器'
                              : isDirectVideo
                                ? '授权视频直链播放器'
                                : '外部公开课链接'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedVideoId(null)}
                            className="h-7 px-2.5 rounded-[8px] ui-surface border border-[var(--border-subtle)] text-[10.5px] font-semibold ui-text-secondary hover:ui-text-primary cursor-pointer"
                          >
                            收起播放器
                          </button>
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

                      {post.localVideoId &&
                        (localVidUrl === 'MISSING' ? (
                          <div className="text-[11px] ui-text-muted py-2">
                            本地视频缓存已清理或不可用，可删除本帖后重新上传。
                          </div>
                        ) : localVidUrl ? (
                          <video
                            src={localVidUrl}
                            poster={post.coverDataUrl}
                            controls
                            playsInline
                            className="w-full max-h-64 rounded-[10px] bg-black"
                          />
                        ) : (
                          <div className="text-[11px] ui-text-muted py-2">正在从本机 IndexedDB 载入视频流...</div>
                        ))}

                      {!post.localVideoId && post.teacherLecture && (
                        <MicroLecturePlayer lecture={post.teacherLecture} />
                      )}

                      {!post.localVideoId && !post.teacherLecture && isDirectVideo && (
                        <video
                          src={resolveApiUrl(sanitizeSafeExternalUrl(post.videoUrl) || '')}
                          poster={post.coverDataUrl}
                          controls
                          playsInline
                          className="w-full max-h-64 rounded-[10px] bg-black"
                        />
                      )}

                      {!post.localVideoId && !post.teacherLecture && !isDirectVideo && (
                        <div className="rounded-[10px] p-3 ui-surface border border-[var(--border-subtle)] text-[11px] ui-text-secondary leading-relaxed space-y-2">
                          <p>
                            为尊重原创版权并避免移动端第三方播放器黑屏受限，站内仅直接播放原创微课与本地/授权 MP4 视频。
                          </p>
                          {sanitizeSafeExternalUrl(post.videoUrl) && (
                            <a
                              href={sanitizeSafeExternalUrl(post.videoUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] ui-btn-accent text-[11px] font-semibold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              前往原平台观看
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Action Strip for Video / Game */}
                  {post.category === 'video' && !isVideoExpanded && (
                    <div className="flex items-center gap-2">
                      <button
                          type="button"
                          onClick={() => setExpandedVideoId(post.id)}
                          className="h-8 px-3 rounded-[9px] ui-btn-accent text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          站内播放视频
                      </button>
                    </div>
                  )}

                  {post.category === 'game' && post.gameCode && (
                    <button
                      type="button"
                      onClick={() => handleLaunchGameFromPost(post)}
                      className="w-full py-2.5 px-3 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Gamepad2 className="w-4 h-4 shrink-0" />
                      <span className="truncate">在工坊试玩《{post.title}》</span>
                      <span className="shrink-0">→</span>
                    </button>
                  )}

                  {/* Handwritten Note Photo Thumbnail (Guides only) */}
                  {post.category === 'guide' && post.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxImg(post.imageDataUrl || null)}
                      className="group relative block w-full max-w-[260px] rounded-[11px] overflow-hidden border border-[var(--border-subtle)] cursor-pointer"
                    >
                      <img
                        src={post.imageDataUrl}
                        alt={`${post.title} 笔记配图`}
                        className="w-full max-h-36 object-cover group-hover:scale-[1.03] transition"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white inline-flex items-center gap-1">
                        <ImageIcon className="w-2.5 h-2.5" />
                        查看大图
                      </span>
                    </button>
                  )}

                  {/* Clean Action Footer: Like + Bookmark + Share Code */}
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={post.likedByMe ? '取消点赞' : '点赞'} aria-pressed={!!post.likedByMe}
                        onClick={() => handleToggleLike(post)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition border"
                        style={
                          post.likedByMe
                            ? {
                                background: 'var(--semantic-err-soft)',
                                borderColor: 'rgba(251, 113, 133, 0.35)',
                                color: 'var(--semantic-err)',
                              }
                            : {
                                background: 'var(--bg-elevated)',
                                borderColor: 'transparent',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.likes}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={post.bookmarkedByMe ? '取消收藏' : '收藏'} aria-pressed={!!post.bookmarkedByMe}
                        onClick={() => handleToggleBookmark(post)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition border"
                        style={
                          post.bookmarkedByMe
                            ? {
                                background: 'var(--relic-soft)',
                                borderColor: 'rgba(230, 195, 106, 0.4)',
                                color: 'var(--relic)',
                              }
                            : {
                                background: 'var(--bg-elevated)',
                                borderColor: 'transparent',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${post.bookmarkedByMe ? 'fill-current' : ''}`} />
                        <span className="tabular-nums">{post.bookmarks}</span>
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
                          className="p-1.5 rounded-full ui-text-muted hover:text-rose-400 cursor-pointer transition"
                          aria-label="撤回分享"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Game Forge Banner */}
      <div className="ui-hero-surface rounded-[16px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 border"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'rgba(34, 211, 238, 0.35)',
              color: 'var(--accent)',
            }}
          >
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold font-display ui-text-primary">万象游戏工坊 · 共创频道</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                style={{ background: 'var(--semantic-ok-soft)', color: 'var(--semantic-ok)' }}
              >
                双引擎可玩
              </span>
            </div>
            <p className="text-[11px] ui-text-muted truncate mt-0.5">
              一句话定制学科小游戏，支持截取游戏画面作封面一键发布茶馆！
            </p>
          </div>
        </div>
        {onJumpToWorkshopSlot && (
          <button
            type="button"
            onClick={onJumpToWorkshopSlot}
            className="px-3.5 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer ui-btn-accent"
          >
            去创作游戏
          </button>
        )}
      </div>

      {/* ================= Anime.js Post Detail Modal ================= */}
      {detailPost && (
        <AnimatedModal
          onClose={() => setDetailPost(null)}
          zIndexClass="z-[90]"
          staggerMs={42}
          panelClassName="theme-adaptive-modal obsidian-glass w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#e6c36a]/32 overflow-hidden shadow-[0_30px_90px_rgba(0,0,0,0.88)] max-h-[calc(var(--vh,1vh)*86)] flex flex-col"
        >
          {(requestClose) => {
            const detailLatex = formatFormulaToLatex(detailPost.formula)
            const detailCover = getMediaCoverSrc(detailPost)
            const discAccent = getDisciplineAccent(detailPost.worldId)
            return (
              <>
                <div className="relative aspect-[16/9] max-h-[296px] shrink-0 overflow-hidden border-b border-white/10">
                  <img src={detailCover} alt={detailPost.title} className="w-full h-full object-cover" />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(4,9,18,0.35) 0%, rgba(6,13,23,0.96) 100%)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="关闭作品详情"
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-3 left-4 right-4 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                        style={{ background: discAccent }}
                      >
                        {getDisciplineLabel(detailPost.worldId)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/60 border border-white/15 text-slate-200">
                        {detailPost.category === 'video'
                          ? '高分视频'
                          : detailPost.category === 'game'
                            ? '自制游戏'
                            : '高分秘籍'}
                      </span>
                      <span className="text-[10.5px] text-slate-300 ml-auto tabular-nums">
                        热度 {getTeaHouseHeatScore(detailPost)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold font-display text-white leading-snug">
                      {detailPost.title}
                    </h3>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3 text-xs">
                  <div data-anime-stagger className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>作者：{detailPost.author}</span>
                    <span>发布：{detailPost.createdAt}</span>
                  </div>

                  <p data-anime-stagger className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {detailPost.content}
                  </p>

                  {detailLatex && (
                    <div data-anime-stagger className="formula-stage rounded-[12px] p-3 overflow-x-auto no-scrollbar">
                      <MathLatex latex={detailLatex} displayMode className="text-sm text-white" />
                    </div>
                  )}

                  {detailPost.tags && detailPost.tags.length > 0 && (
                    <div data-anime-stagger className="flex flex-wrap gap-1.5">
                      {detailPost.tags.map((tg) => (
                        <span
                          key={tg}
                          className="px-2 py-0.5 rounded-full text-[10px] bg-white/8 border border-white/10 text-slate-300"
                        >
                          #{tg}
                        </span>
                      ))}
                    </div>
                  )}

                  <div data-anime-stagger className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    {detailPost.category === 'game' && detailPost.gameCode && (
                      <button
                        type="button"
                        onClick={() => {
                          requestClose()
                          handleLaunchGameFromPost(detailPost)
                        }}
                        className="flex-1 h-10 px-4 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Gamepad2 className="w-4 h-4" />
                        立即试玩该游戏
                      </button>
                    )}
                    {detailPost.category === 'video' && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedVideoId(detailPost.id)
                          requestClose()
                        }}
                        className="flex-1 h-10 px-4 rounded-[11px] order-cta font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        展开站内视频播放器
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleLike(detailPost)}
                      className="h-10 px-3 rounded-[11px] bg-white/8 border border-white/12 text-xs font-semibold text-slate-100 flex items-center gap-1 cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${detailPost.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                      {detailPost.likes}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(detailPost)}
                      className="h-10 px-3 rounded-[11px] bg-white/8 border border-white/12 text-xs font-semibold text-slate-100 flex items-center gap-1 cursor-pointer"
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${detailPost.bookmarkedByMe ? 'fill-amber-300 text-amber-300' : ''}`} />
                      {detailPost.bookmarks}
                    </button>
                  </div>
                </div>
              </>
            )
          }}
        </AnimatedModal>
      )}

      {/* ================= Anime.js Upload Modal (Guide / Video with Cover Capture / Game with Live Cover Capture) ================= */}
      {showCompose && (
        <AnimatedModal
          onClose={() => {
            setShowCompose(false)
            setShowGameCaptureStage(false)
            setFormErr(null)
          }}
          zIndexClass="z-[90]"
          staggerMs={30}
          panelClassName="theme-adaptive-modal obsidian-glass w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#e6c36a]/30 max-h-[calc(var(--vh,1vh)*88)] sm:max-h-[calc(var(--vh,1vh)*86)] flex flex-col overflow-hidden shadow-[0_30px_90px_rgba(0,0,0,0.88)]"
        >
          {(requestClose) => (
            <>
              <div className="shrink-0 px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-[#0a1c2d] via-[#0b1525] to-[#1d180e]">
                <div className="flex items-center gap-2">
                  <Coffee className="w-4 h-4 text-[#e6c36a]" />
                  <h3 className="text-sm font-bold font-display text-white">发布秘籍 / 视频 / 自制游戏</h3>
                </div>
                <button
                  type="button"
                  onClick={requestClose}
                  className="w-8 h-8 rounded-[9px] bg-white/8 hover:bg-white/16 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                  aria-label="关闭窗口"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3.5 text-xs">
                {formErr && (
                  <div className="rounded-[10px] px-3 py-2 text-xs bg-rose-500/15 text-rose-200 border border-rose-400/35">
                    {formErr}
                  </div>
                )}

                {/* Category Selector */}
                <div
                  data-anime-stagger
                  className="p-0.5 rounded-[10px] grid grid-cols-3 border border-white/12 bg-white/5"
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
                      onClick={() => {
                        if (composeCategory === c.id) return
                        setComposeCategory(c.id)
                        setTitle('')
                        setContent('')
                        setFormula('')
                        setVideoUrl('')
                        setLocalVideoFile(null)
                        setImageDataUrl(undefined)
                        setCoverDataUrl(undefined)
                        setCoverOrigin('none')
                        setVideoPreviewErr(null)
                        setShowGameCaptureStage(false)
                        setFormErr(null)
                      }}
                      className={`py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer transition ${
                        composeCategory === c.id ? 'ui-pill-active' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div data-anime-stagger className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">创作者昵称</label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      maxLength={18}
                      placeholder="例如：计科23·阿白"
                      className="w-full rounded-[10px] px-3 py-2 text-xs ui-input"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      {composeCategory === 'video'
                        ? '视频标题 *'
                        : composeCategory === 'game'
                          ? '游戏标题 *'
                          : '秘籍标题 *'}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={50}
                      placeholder={
                        composeCategory === 'video'
                          ? '如：5分钟讲透链式法则易错点'
                          : composeCategory === 'game'
                            ? '如：Python print 终端实操大闯关'
                            : '一句话点出核心口诀'
                      }
                      className="w-full rounded-[10px] px-3 py-2 text-xs ui-input"
                    />
                  </div>
                </div>

                {/* Discipline Chips */}
                <div data-anime-stagger className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-300">所属大陆 / 学科</label>
                  <div className="flex flex-wrap gap-1.5">
                    {TEAHOUSE_DISCIPLINES.filter((d) => d.id !== 'all').map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setComposeWorldId(d.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer border transition ${
                          composeWorldId === d.id
                            ? 'text-white border-transparent'
                            : 'text-slate-300 border-white/12 bg-white/5 hover:border-white/30'
                        }`}
                        style={composeWorldId === d.id ? { background: d.accent } : undefined}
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
                          topic === t.id
                            ? 'text-[#04161c] border-transparent font-bold'
                            : 'text-slate-400 border-white/12 bg-white/5'
                        }`}
                        style={topic === t.id ? { background: 'var(--accent)' } : undefined}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* VIDEO SOURCE + INTERACTIVE FRAME CAPTURE STUDIO */}
                {composeCategory === 'video' && (
                  <div
                    data-anime-stagger
                    className="space-y-3 rounded-[14px] bg-[#071322] p-3.5 border border-cyan-400/22"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#3fe0ee] flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5" />
                        原创短视频上传与封面截取台
                      </span>
                      <span className="text-[10px] text-slate-400">本地 MP4/WebM 或授权直链</span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          ref={videoFileRef}
                          type="file"
                          accept="video/mp4,video/webm,video/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null
                            setLocalVideoFile(f)
                            if (f && !title.trim()) {
                              setTitle(f.name.replace(/\.[^/.]+$/, '').slice(0, 42))
                            }
                            e.target.value = ''
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => videoFileRef.current?.click()}
                          className="flex-1 py-2.5 px-3 rounded-[9px] border border-dashed border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/16 text-xs text-cyan-100 flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#3fe0ee] shrink-0" />
                          <span className="truncate">
                            {localVideoFile
                              ? `已选：${localVideoFile.name} (${(localVideoFile.size / 1024 / 1024).toFixed(1)} MB)`
                              : '上传本地原创 MP4 / WebM 视频（支持逐帧截封面）'}
                          </span>
                        </button>
                        {localVideoFile && (
                          <button
                            type="button"
                            onClick={() => setLocalVideoFile(null)}
                            className="h-9 px-2.5 rounded-[9px] bg-white/8 text-slate-300 hover:text-white cursor-pointer"
                            title="移除本地视频"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <input
                        type="url"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="选填：授权 MP4 直链或公开课外链"
                        className="w-full rounded-[9px] px-2.5 py-2 text-xs font-mono ui-input"
                      />
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        合规提示：请仅上传本人原创录屏或已获授权的视频直链，站内不嵌入第三方版权视频播放器。
                      </p>
                    </div>

                    {/* Live HTML5 Video Frame Scrubber & Snapshot Capture */}
                    {directRemoteVideoPreviewUrl && (
                      <div className="rounded-[12px] p-2.5 bg-black/50 border border-white/12 space-y-2">
                        <div className="flex items-center justify-between text-[10.5px] text-slate-300">
                          <span className="font-semibold text-[#e6c36a]">拖动进度条挑选最清晰的一帧：</span>
                          <span className="font-mono tabular-nums">
                            {formatTimeSec(videoCurrentTime)} / {formatTimeSec(videoDuration)}
                          </span>
                        </div>
                        <video
                          ref={captureVideoRef}
                          src={directRemoteVideoPreviewUrl}
                          crossOrigin={composeVideoPreviewUrl ? undefined : 'anonymous'}
                          controls
                          muted
                          playsInline
                          preload="auto"
                          onLoadedMetadata={(e) => {
                            const v = e.currentTarget
                            setVideoPreviewErr(null)
                            const finiteDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0
                            setVideoDuration(finiteDur)
                            const targetT = finiteDur > 0 ? Math.min(1.0, finiteDur * 0.15) : 0
                            if (targetT > 0.05) {
                              pendingAutoSeekRef.current = true
                              v.currentTime = targetT
                            } else {
                              pendingAutoSeekRef.current = false
                            }
                          }}
                          onDurationChange={(e) => {
                            const v = e.currentTarget
                            if (Number.isFinite(v.duration) && v.duration > 0) {
                              setVideoDuration(v.duration)
                            }
                          }}
                          onSeeked={(e) => {
                            const v = e.currentTarget
                            setVideoCurrentTime(v.currentTime)
                            pendingAutoSeekRef.current = false
                            const fileKey = localVideoFile
                              ? `${localVideoFile.name}-${localVideoFile.size}`
                              : directRemoteVideoPreviewUrl
                            if (coverOrigin !== 'manual' && autoCapturedForFileRef.current !== fileKey) {
                              if (handleCaptureVideoFrameNow(true)) {
                                autoCapturedForFileRef.current = fileKey
                              }
                            }
                          }}
                          onLoadedData={() => {
                            if (pendingAutoSeekRef.current) return
                            const fileKey = localVideoFile
                              ? `${localVideoFile.name}-${localVideoFile.size}`
                              : directRemoteVideoPreviewUrl
                            if (coverOrigin !== 'manual' && autoCapturedForFileRef.current !== fileKey) {
                              if (handleCaptureVideoFrameNow(true)) {
                                autoCapturedForFileRef.current = fileKey
                              }
                            }
                          }}
                          onError={() => {
                            setVideoPreviewErr(
                              '该外部视频因跨域或格式限制无法加载预览帧，请直接点击下方「上传自定义封面」或「生成片头封面」',
                            )
                          }}
                          onTimeUpdate={(e) => setVideoCurrentTime(e.currentTarget.currentTime)}
                          className="w-full max-h-44 rounded-[9px] bg-black"
                        />
                        {videoPreviewErr && (
                          <div className="rounded-[9px] px-2.5 py-2 bg-amber-500/15 border border-amber-400/35 text-[10.5px] text-amber-200 flex items-center justify-between gap-2">
                            <span>{videoPreviewErr}</span>
                            <button
                              type="button"
                              onClick={handleGenerateVideoPoster}
                              className="px-2 py-1 rounded bg-amber-400 text-slate-950 font-bold shrink-0 cursor-pointer"
                            >
                              生成片头封面
                            </button>
                          </div>
                        )}
                        {Number.isFinite(videoDuration) && videoDuration > 0 ? (
                          <div className="space-y-1.5">
                            <input
                              type="range"
                              min={0}
                              max={videoDuration}
                              step={0.1}
                              value={Math.min(videoCurrentTime, videoDuration)}
                              onChange={(e) => {
                                const nextT = Number(e.target.value)
                                if (!Number.isFinite(nextT)) return
                                setVideoCurrentTime(nextT)
                                if (captureVideoRef.current) captureVideoRef.current.currentTime = nextT
                              }}
                              className="w-full accent-[#22d3ee] cursor-pointer"
                            />
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="flex items-center gap-1">
                                {[
                                  { label: '开头', ratio: 0.05 },
                                  { label: '25%', ratio: 0.25 },
                                  { label: '50%', ratio: 0.5 },
                                  { label: '75%', ratio: 0.75 },
                                ].map((pt) => (
                                  <button
                                    key={pt.label}
                                    type="button"
                                    onClick={() => {
                                      const nextT = videoDuration * pt.ratio
                                      if (!Number.isFinite(nextT)) return
                                      setVideoCurrentTime(nextT)
                                      if (captureVideoRef.current) captureVideoRef.current.currentTime = nextT
                                    }}
                                    className="px-2 py-0.5 rounded bg-white/8 hover:bg-white/15 text-[10px] text-slate-300 cursor-pointer"
                                  >
                                    {pt.label}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCaptureVideoFrameNow(false)}
                                className="h-8 px-3 rounded-[9px] ui-btn-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                                截取当前帧为封面
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                            <span className="text-[10px] text-slate-400">
                              播放或暂停在理想画面后点击右侧快门：
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCaptureVideoFrameNow(false)}
                              className="h-8 px-3 rounded-[9px] ui-btn-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Scissors className="w-3.5 h-3.5" />
                              截取当前帧为封面
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* GAME SOURCE + LIVE CANVAS SCREEN CAPTURE STUDIO */}
                {composeCategory === 'game' && (
                  <div
                    data-anime-stagger
                    className="space-y-2.5 rounded-[14px] bg-[#071322] p-3.5 border border-[#e6c36a]/28"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-[#e6c36a] flex items-center gap-1.5">
                        <Gamepad2 className="w-3.5 h-3.5" />
                        选择自制工坊游戏与画面取景
                      </label>
                      {selectedForgedGame && (
                        <button
                          type="button"
                          onClick={() => setShowGameCaptureStage((v) => !v)}
                          className="text-[10.5px] font-semibold text-[#3fe0ee] underline cursor-pointer"
                        >
                          {showGameCaptureStage ? '收起实时取景器' : '展开实时游戏画面取景'}
                        </button>
                      )}
                    </div>

                    {myForgedGames.length === 0 ? (
                      <div className="rounded-[10px] bg-white/5 p-3 text-[11px] text-slate-300 space-y-2">
                        <div>暂无自制游戏，可去「万象游戏工坊」创作，或直接载入内置学科游戏体验截取封面：</div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const sample = compileDeterministicGame({
                                topicPrompt: 'print() 打印格式实战',
                                worldId: 'cybermatrix',
                                subject: 'Python',
                                templateId: 'terminal_lab',
                                artStyle: 'cyber_neon',
                                difficulty: 'standard',
                              })
                              saveForgedGame(sample)
                              setGameLibNonce((n) => n + 1)
                              setSelectedGameId(sample.id)
                              setComposeWorldId(sample.worldId)
                              setTitle(sample.title.replace(/^《|》$/g, ''))
                              setContent('把 Python print() 的 sep 分隔符、end 结尾与 f-string 做成了终端实操闯关小游戏，欢迎试玩！')
                              setCoverDataUrl(synthesizeGameCoverCanvas(sample))
                              setShowGameCaptureStage(true)
                              triggerToast('✨ 已生成可玩示例游戏并展开实时画面取景器！')
                            }}
                            className="px-2.5 py-1.5 rounded-[8px] ui-btn-accent text-[10.5px] font-bold cursor-pointer"
                          >
                            一键载入示例学科游戏并取景
                          </button>
                          {onJumpToWorkshopSlot && (
                            <button
                              type="button"
                              onClick={() => {
                                requestClose()
                                onJumpToWorkshopSlot()
                              }}
                              className="px-2.5 py-1.5 rounded-[8px] bg-white/10 hover:bg-white/16 border border-white/15 text-[10.5px] font-semibold text-white cursor-pointer"
                            >
                              前往游戏工坊创作 →
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <select
                          value={selectedForgedGame?.id || ''}
                          onChange={(e) => {
                            const nextId = e.target.value
                            setSelectedGameId(nextId)
                            const picked = myForgedGames.find((g) => g.id === nextId)
                            if (picked) {
                              setTitle(picked.title.replace(/^《|》$/g, ''))
                              setComposeWorldId(picked.worldId)
                              setCoverDataUrl(picked.coverDataUrl || synthesizeGameCoverCanvas(picked))
                            }
                          }}
                          className="w-full px-3 py-2 rounded-[10px] ui-input text-xs"
                        >
                          {myForgedGames.map((g) => (
                            <option key={g.id} value={g.id}>
                              [{g.subject}] {g.title}
                            </option>
                          ))}
                        </select>

                        {/* Live Embedded Game Canvas Capture Stage */}
                        {showGameCaptureStage && selectedForgedGame && (
                          <div className="rounded-[12px] p-2.5 bg-black/55 border border-cyan-400/25 space-y-2">
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="text-slate-300">可试玩到精彩画面后点击右侧快门：</span>
                              <button
                                type="button"
                                onClick={handleCaptureGameFrameNow}
                                className="h-8 px-3 rounded-[9px] ui-btn-accent text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                截取当前游戏画面
                              </button>
                            </div>
                            <CanvasDslPlayer
                              game={selectedForgedGame}
                              onCaptureReady={(fn) => {
                                gameCanvasCaptureRef.current = fn
                              }}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* SHARED COVER PICKER PANEL (Required for Videos & Games!) */}
                {(composeCategory === 'video' || composeCategory === 'game') && (
                  <div
                    data-anime-stagger
                    className="space-y-2 rounded-[14px] p-3 border border-[#e6c36a]/30 bg-[#0b1626]"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-[#e6c36a]" />
                        作品封面 (16:9) *
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <input
                          ref={coverFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleSelectCoverFile(e.target.files?.[0])
                            e.target.value = ''
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadingCover}
                          onClick={() => coverFileInputRef.current?.click()}
                          className="h-7 px-2.5 rounded-[8px] bg-white/10 hover:bg-white/16 border border-white/15 text-[10.5px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3 text-[#e6c36a]" />
                          {uploadingCover ? '裁剪中...' : '上传自定义封面'}
                        </button>

                        {composeCategory === 'video' ? (
                          directRemoteVideoPreviewUrl ? (
                            <button
                              type="button"
                              onClick={() => handleCaptureVideoFrameNow(false)}
                              className="h-7 px-2.5 rounded-[8px] bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-[10.5px] font-bold text-cyan-100 flex items-center gap-1 cursor-pointer"
                            >
                              <Scissors className="w-3 h-3" />
                              截取视频帧
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleGenerateVideoPoster}
                              className="h-7 px-2.5 rounded-[8px] bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-[10.5px] font-bold text-cyan-100 flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              生成片头封面
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={!selectedForgedGame}
                            onClick={() => {
                              if (!showGameCaptureStage && selectedForgedGame) {
                                setShowGameCaptureStage(true)
                              } else {
                                handleCaptureGameFrameNow()
                              }
                            }}
                            className="h-7 px-2.5 rounded-[8px] bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-[10.5px] font-bold text-cyan-100 flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Camera className="w-3 h-3" />
                            {showGameCaptureStage ? '快门截取画面' : '从游戏画面截取'}
                          </button>
                        )}
                      </div>
                    </div>

                    {coverDataUrl ? (
                      <div className="relative w-full aspect-video rounded-[11px] overflow-hidden border border-[#e6c36a]/40 bg-black">
                        <img src={coverDataUrl} alt="封面预览" className="w-full h-full object-cover" />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 flex items-end justify-between gap-2">
                          <span className="text-xs font-bold font-display text-white truncate">
                            {title.trim() || '预览标题将显示在这里'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9.5px] text-[#e6c36a] shrink-0">
                            16:9 封面就绪
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCoverDataUrl(undefined)
                            setCoverOrigin('none')
                          }}
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                          title="清除封面"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-[10px] border border-dashed border-white/18 bg-white/[0.03] py-5 text-center text-[11px] text-slate-400">
                        {composeCategory === 'video'
                          ? '选择本地视频后将自动截取首帧，或点击上方上传自定义封面 / 生成片头封面'
                          : '点击上方「从游戏画面截取」或「上传自定义封面」为你的游戏配上高颜值封面'}
                      </div>
                    )}
                  </div>
                )}

                <div data-anime-stagger className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-300">正文说明 *</label>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder="写下你的避坑口诀、视频核心亮点或自制游戏玩法说明..."
                    className="w-full rounded-[10px] px-3 py-2 text-xs ui-input resize-none"
                  />
                </div>

                {composeCategory === 'guide' && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-300">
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
                        <div className="formula-stage rounded-[10px] px-3 py-2 overflow-x-auto no-scrollbar">
                          <MathLatex latex={liveFormulaLatex} className="text-xs text-white" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-300">笔记配图（可选）</label>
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
                        <div className="relative inline-block rounded-[10px] overflow-hidden border border-white/15">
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
                          className="w-full py-2 px-3 rounded-[10px] border border-dashed border-white/20 text-xs text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer hover:border-cyan-400/45"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#3fe0ee]" />
                          <span>{uploadingImg ? '正在压缩...' : '添加手写笔记配图'}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={requestClose}
                    className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-slate-300 border border-white/15 bg-white/5 cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSubmitPost()}
                    className="px-4 py-2 rounded-[10px] text-xs font-bold order-cta cursor-pointer"
                  >
                    发布到弈理茶馆
                  </button>
                </div>
              </div>
            </>
          )}
        </AnimatedModal>
      )}

      {/* ================= Anime.js Import Share-Code Modal ================= */}
      {showImport && (
        <AnimatedModal
          onClose={() => setShowImport(false)}
          zIndexClass="z-[90]"
          staggerMs={38}
          panelClassName="theme-adaptive-modal obsidian-glass w-full sm:max-w-md rounded-t-[22px] sm:rounded-[22px] border border-[#e6c36a]/28 p-5 space-y-3 shadow-2xl"
        >
          {(requestClose) => (
            <>
              <div data-anime-stagger className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display text-white">粘贴茶馆口令或自制游戏口令</h3>
                <button
                  type="button"
                  onClick={requestClose}
                  className="p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p data-anime-stagger className="text-[11px] text-slate-400">
                支持以 <code className="font-mono text-[#3fe0ee]">AXIOM-TEA:</code>（秘籍/视频）或{' '}
                <code className="font-mono text-[#e6c36a]">AXIOM-GAME:</code>（自制游戏）开头的口令。
              </p>
              {importErr && (
                <div className="rounded-[10px] px-3 py-2 text-xs bg-rose-500/15 text-rose-200 border border-rose-400/35">
                  {importErr}
                </div>
              )}
              <textarea
                data-anime-stagger
                value={importCode}
                onChange={(e) => setImportCode(e.target.value)}
                rows={3}
                placeholder="在此粘贴 AXIOM-TEA:... 或 AXIOM-GAME:..."
                className="w-full rounded-[10px] px-3 py-2 text-xs font-mono ui-input resize-none"
              />
              <div data-anime-stagger className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={requestClose}
                  className="px-3.5 py-2 rounded-[10px] text-xs font-medium text-slate-300 border border-white/15 bg-white/5 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  className="px-4 py-2 rounded-[10px] text-xs font-bold order-cta cursor-pointer"
                >
                  立即导入茶馆
                </button>
              </div>
            </>
          )}
        </AnimatedModal>
      )}

      {/* Anime.js Image Lightbox */}
      {lightboxImg && (
        <AnimatedModal
          onClose={() => setLightboxImg(null)}
          zIndexClass="z-[95]"
          sheetOnMobile={false}
          panelClassName="max-w-[92vw] max-h-[88vh]"
        >
          {(requestClose) => (
            <div className="relative">
              <img
                src={lightboxImg}
                alt="笔记大图"
                onClick={requestClose}
                className="max-w-full max-h-[85vh] rounded-[14px] shadow-2xl object-contain border border-white/15 cursor-pointer"
              />
              <button
                type="button"
                onClick={requestClose}
                className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-[#091221] border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer"
                aria-label="关闭大图"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </AnimatedModal>
      )}
    </div>
  )
}
