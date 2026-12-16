import { useMemo, useRef, useState } from 'react'
import {
  Camera,
  Check,
  Coffee,
  Copy,
  Download,
  Heart,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { MathLatex } from './MathLatex'
import {
  TEAHOUSE_TOPICS,
  compressNoteImage,
  decodeTeaHouseCode,
  encodeTeaHouseCode,
  formatFormulaToLatex,
  getTopicLabel,
  loadTeaHouseNickname,
  loadTeaHousePosts,
  saveTeaHouseNickname,
  saveTeaHousePosts,
  type TeaHousePost,
  type TeaHouseTopic,
} from '../utils/teahouseStore'

interface Props {
  onJumpToWorkshopSlot?: () => void
}

export function TeaHouseView({ onJumpToWorkshopSlot }: Props) {
  const [posts, setPosts] = useState<TeaHousePost[]>(() => loadTeaHousePosts())
  const [selectedTopic, setSelectedTopic] = useState<TeaHouseTopic>('all')
  const [showCompose, setShowCompose] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [lightboxImg, setLightboxImg] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // Compose form state
  const [author, setAuthor] = useState(() => loadTeaHouseNickname() || '阿克西姆棋手')
  const [topic, setTopic] = useState<Exclude<TeaHouseTopic, 'all'>>('derivative')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formula, setFormula] = useState('')
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  // Import code state
  const [importCode, setImportCode] = useState('')
  const [importErr, setImportErr] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const triggerToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur))
    }, 2200)
  }

  const filteredPosts = useMemo(() => {
    if (selectedTopic === 'all') return posts
    return posts.filter((p) => p.topic === selectedTopic)
  }, [posts, selectedTopic])

  const liveFormulaLatex = useMemo(() => formatFormulaToLatex(formula), [formula])

  const updatePosts = (next: TeaHousePost[]) => {
    setPosts(next)
    saveTeaHousePosts(next)
  }

  const handleToggleLike = (id: string) => {
    const next = posts.map((p) => {
      if (p.id !== id) return p
      const liked = !p.likedByMe
      return {
        ...p,
        likedByMe: liked,
        likes: Math.max(0, p.likes + (liked ? 1 : -1)),
      }
    })
    updatePosts(next)
  }

  const handleDelete = (id: string) => {
    updatePosts(posts.filter((p) => p.id !== id))
    triggerToast('已撤回这条心得')
  }

  const handleCopyShareCode = async (post: TeaHousePost) => {
    try {
      const code = encodeTeaHouseCode(post)
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code)
      } else {
        const ta = document.createElement('textarea')
        ta.value = code
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      triggerToast('已复制茶馆口令，发给同学点「导入」即可查看')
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

  const handleSubmitPost = () => {
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    const cleanAuthor = author.trim() || '阿克西姆棋手'
    if (!cleanTitle) {
      setFormErr('给这条妙手心得起个简短标题吧')
      return
    }
    if (cleanContent.length < 6) {
      setFormErr('心得正文至少写 6 个字，方便同学看懂思路')
      return
    }
    saveTeaHouseNickname(cleanAuthor)
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const newPost: TeaHousePost = {
      id: `user-${Date.now()}`,
      author: cleanAuthor.slice(0, 18),
      topic,
      title: cleanTitle.slice(0, 50),
      content: cleanContent.slice(0, 500),
      formula: formula.trim() ? formula.trim().slice(0, 180) : undefined,
      imageDataUrl,
      likes: 1,
      likedByMe: true,
      createdAt: `今天 ${hh}:${mm}`,
      isMine: true,
    }
    updatePosts([newPost, ...posts])
    setSelectedTopic('all')
    setTitle('')
    setContent('')
    setFormula('')
    setImageDataUrl(undefined)
    setFormErr(null)
    setShowCompose(false)
    triggerToast('已投递到「弈理茶馆」，妙手 +1！')
  }

  const handleImportSubmit = () => {
    setImportErr(null)
    try {
      const imported = decodeTeaHouseCode(importCode)
      updatePosts([imported, ...posts])
      setSelectedTopic('all')
      setImportCode('')
      setShowImport(false)
      triggerToast(`已收入「${imported.author}」的妙手心得`)
    } catch (e) {
      setImportErr(e instanceof Error ? e.message : '口令解析失败')
    }
  }

  return (
    <div data-no-rubber="true" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      {/* Compact Floating Toast */}
      {toast && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap"
          style={{ background: 'var(--accent)' }}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Header Card: 弈理茶馆 · 妙手心得 */}
      <div className="ui-surface rounded-[16px] p-3.5 md:p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Coffee className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="text-sm font-bold ui-text-primary">弈理茶馆 · 妙手心得</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {posts.length} 条锦囊
              </span>
            </div>
            <p className="text-[11px] ui-text-muted mt-1 leading-relaxed">
              复盘对局聊妙手，分享你的高数避坑口诀、公式秒招或手写草稿，也能给同学点「妙手 +1」
            </p>
          </div>
        </div>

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
            <span>投递我的妙手心得</span>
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
            <span>粘贴茶馆口令导入</span>
          </button>
        </div>

        {/* Horizontal Scrollable Topic Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {TEAHOUSE_TOPICS.map((t) => {
            const active = selectedTopic === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTopic(t.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition border ${
                  active
                    ? 'text-white border-transparent'
                    : 'ui-text-secondary border-[var(--border-subtle)] hover:ui-text-primary'
                }`}
                style={active ? { background: 'var(--accent)' } : { background: 'var(--bg-elevated)' }}
              >
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Insights Feed */}
      {filteredPosts.length === 0 ? (
        <div className="ui-surface rounded-[16px] p-6 text-center space-y-2">
          <div className="text-xs font-semibold ui-text-primary">这个题型暂时还没有心得</div>
          <div className="text-[11px] ui-text-muted">来当第一位茶馆掌柜，发一条防坑妙招吧</div>
          <button
            type="button"
            onClick={() => {
              if (selectedTopic !== 'all') setTopic(selectedTopic)
              setShowCompose(true)
            }}
            className="mt-1 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            + 发布首条{getTopicLabel(selectedTopic)}心得
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredPosts.map((post) => {
            const latex = formatFormulaToLatex(post.formula)
            return (
              <article key={post.id} className="ui-surface rounded-[15px] p-3.5 space-y-2.5">
                {/* Meta Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {getTopicLabel(post.topic)}
                    </span>
                    {post.featured && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0 inline-flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5" />
                        精选
                      </span>
                    )}
                    {post.isMine && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 shrink-0">
                        我投递的
                      </span>
                    )}
                    <span className="text-[11px] font-medium ui-text-secondary truncate">{post.author}</span>
                  </div>
                  <span className="text-[10px] ui-text-muted shrink-0 tabular-nums">{post.createdAt}</span>
                </div>

                {/* Title & Body */}
                <div className="space-y-1">
                  <h3 className="text-[13px] font-bold ui-text-primary leading-snug">{post.title}</h3>
                  <p className="text-xs ui-text-secondary leading-relaxed whitespace-pre-wrap">{post.content}</p>
                </div>

                {/* Rendered KaTeX Formula Box */}
                {latex && (
                  <div
                    className="rounded-[10px] px-3 py-2 border border-[var(--border-subtle)] overflow-x-auto no-scrollbar"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <MathLatex latex={latex} className="text-xs ui-text-primary" />
                  </div>
                )}

                {/* Optional Handwritten Note Thumbnail */}
                {post.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxImg(post.imageDataUrl || null)}
                    className="group relative block w-full max-w-[240px] rounded-[10px] overflow-hidden border border-[var(--border-subtle)] cursor-pointer"
                  >
                    <img
                      src={post.imageDataUrl}
                      alt={`${post.title} 手写笔记`}
                      className="w-full max-h-36 object-cover group-hover:scale-[1.02] transition"
                    />
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[10px] text-white inline-flex items-center gap-1">
                      <ImageIcon className="w-2.5 h-2.5" />
                      查看大图
                    </span>
                  </button>
                )}

                {/* Action Footer */}
                <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                      post.likedByMe
                        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                        : 'ui-text-secondary hover:ui-text-primary'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                    <span>妙手 {post.likes}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyShareCode(post)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium ui-text-secondary hover:ui-text-primary inline-flex items-center gap-1 cursor-pointer transition"
                      style={{ background: 'var(--bg-elevated)' }}
                    >
                      <Copy className="w-3 h-3" />
                      <span>分享口令</span>
                    </button>

                    {post.isMine && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        className="p-1.5 rounded-full ui-text-muted hover:text-rose-500 cursor-pointer transition"
                        aria-label="撤回心得"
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

      {/* Reserved Future Slot Preview: Creative Workshop (Coming Soon) */}
      <div
        className="rounded-[15px] p-3.5 border border-dashed border-[var(--border-subtle)] flex items-center justify-between gap-3"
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
              <span className="text-xs font-bold ui-text-primary">创意工坊 · 棋谱工坊</span>
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold border border-[var(--border-subtle)] ui-text-muted">
                未来版本预留
              </span>
            </div>
            <p className="text-[11px] ui-text-muted truncate mt-0.5">
              自制微积分 Boss 关卡 · 棋谱口令互战 · 自定义剧情皮肤（筹备中）
            </p>
          </div>
        </div>
        {onJumpToWorkshopSlot && (
          <button
            type="button"
            onClick={onJumpToWorkshopSlot}
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer border border-[var(--border-subtle)] ui-text-secondary hover:ui-text-primary"
          >
            查看蓝图
          </button>
        )}
      </div>

      {/* ================= Compose Insight Modal ================= */}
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
                <h3 className="text-sm font-bold ui-text-primary">投递妙手心得 · 弈理茶馆</h3>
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

            {/* Author + Topic */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">棋手昵称</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                maxLength={18}
                placeholder="例如：计科23·阿白"
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-text-primary border border-[var(--border-subtle)] outline-none focus:border-[var(--accent)]"
                style={{ background: 'var(--bg-elevated)' }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">所属高数题型</label>
              <div className="flex flex-wrap gap-1.5">
                {TEAHOUSE_TOPICS.filter((t) => t.id !== 'all').map((t) => {
                  const active = topic === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopic(t.id as Exclude<TeaHouseTopic, 'all'>)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition border ${
                        active ? 'text-white border-transparent' : 'ui-text-secondary border-[var(--border-subtle)]'
                      }`}
                      style={active ? { background: 'var(--accent)' } : { background: 'var(--bg-elevated)' }}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">妙手标题 *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={50}
                placeholder="一句话点出核心口诀或避坑点"
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-text-primary border border-[var(--border-subtle)] outline-none focus:border-[var(--accent)]"
                style={{ background: 'var(--bg-elevated)' }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">心得正文 *</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="写下你的解题步骤、踩坑教训或考前记忆顺口溜..."
                className="w-full rounded-[10px] px-3 py-2 text-xs ui-text-primary border border-[var(--border-subtle)] outline-none focus:border-[var(--accent)] resize-none"
                style={{ background: 'var(--bg-elevated)' }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">
                核心公式（可选 · 支持 2xcos(x^2) 人类写法或 LaTeX）
              </label>
              <input
                type="text"
                value={formula}
                onChange={(e) => setFormula(e.target.value)}
                maxLength={180}
                placeholder="如：2x*cos(x^2) 或 \int u\,dv = uv - \int v\,du"
                className="w-full rounded-[10px] px-3 py-2 text-xs font-mono ui-text-primary border border-[var(--border-subtle)] outline-none focus:border-[var(--accent)]"
                style={{ background: 'var(--bg-elevated)' }}
              />
              {liveFormulaLatex && (
                <div
                  className="rounded-[10px] px-3 py-2 border border-[var(--border-subtle)] overflow-x-auto no-scrollbar"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <div className="text-[10px] ui-text-muted mb-0.5">实时公式预览</div>
                  <MathLatex latex={liveFormulaLatex} className="text-xs ui-text-primary" />
                </div>
              )}
            </div>

            {/* Optional Handwritten Note Photo Upload */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold ui-text-secondary">手写笔记 / 草稿配图（可选，自动压缩）</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleSelectImage(e.target.files?.[0])}
              />
              {imageDataUrl ? (
                <div className="relative inline-block rounded-[10px] overflow-hidden border border-[var(--border-subtle)]">
                  <img src={imageDataUrl} alt="笔记预览" className="max-h-32 object-cover" />
                  <button
                    type="button"
                    onClick={() => setImageDataUrl(undefined)}
                    className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                    aria-label="移除图片"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-[10px] border border-dashed border-[var(--border-subtle)] text-xs ui-text-secondary hover:ui-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--bg-elevated)' }}
                >
                  <Camera className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{uploadingImg ? '正在压缩图片...' : '拍照或选择手写笔记图片'}</span>
                </button>
              )}
            </div>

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
                onClick={handleSubmitPost}
                className="px-4 py-2 rounded-[10px] text-xs font-semibold text-white cursor-pointer shadow-xs"
                style={{ background: 'var(--accent)' }}
              >
                投递到弈理茶馆
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= Import Share-Code Modal ================= */}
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
              <h3 className="text-sm font-bold ui-text-primary">粘贴同学的「茶馆口令」</h3>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
                aria-label="关闭导入"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] ui-text-muted">
              无需联网云同步，粘贴以 <code className="font-mono">AXIOM-TEA:</code> 开头的口令即可收入对方的高数妙手心得。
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
              placeholder="在此粘贴 AXIOM-TEA:..."
              className="w-full rounded-[10px] px-3 py-2 text-xs font-mono ui-text-primary border border-[var(--border-subtle)] outline-none focus:border-[var(--accent)] resize-none"
              style={{ background: 'var(--bg-elevated)' }}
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

      {/* ================= Image Lightbox ================= */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <img
            src={lightboxImg}
            alt="手写笔记大图"
            className="max-w-full max-h-[85vh] rounded-[12px] shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
