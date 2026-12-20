import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { shortBiliCode, teaPlayerUrl } from '../utils/teaVideo'

const nativeVideo = registerPlugin<{ resolve(options: { code: string }): Promise<{ url: string }> }>('TeaVideo')

export function TeaVideoPlayer({ url, title }: { url: string; title: string }) {
  const code = teaPlayerUrl(url) ? undefined : shortBiliCode(url)
  const [player, setPlayer] = useState(() => teaPlayerUrl(url))
  const [resolving, setResolving] = useState(Boolean(code))
  const [manual, setManual] = useState('')
  const [edit, setEdit] = useState(false)
  useEffect(() => {
    if (!code) return
    let active = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6500)
    const resolve = async () => {
      try {
        const target = Capacitor.getPlatform() === 'android'
          ? await nativeVideo.resolve({ code })
          : await fetch('https://b23.tv/' + code, { signal: controller.signal, credentials: 'omit' })
        if (active) setPlayer(teaPlayerUrl(target.url))
      } catch { /* Web CORS restrictions: offer direct video ID entry. */ }
      finally { if (active) setResolving(false) }
    }
    void resolve()
    return () => { active = false; clearTimeout(timeout); controller.abort() }
  }, [code])
  const replacement = teaPlayerUrl(manual)
  if (resolving) return <p className="text-xs ui-text-muted">正在识别视频分集…</p>
  return (
    <>
      {player && <iframe title={title} src={player} allowFullScreen allow="autoplay; fullscreen; picture-in-picture"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        className="block w-full aspect-video rounded-xl bg-black border-0" />}
      {player && !edit ? (
        <button className="text-xs ui-text-muted" onClick={() => setEdit(true)}>播放受限？更换视频地址</button>
      ) : (
        <div className="space-y-2 ui-text-secondary text-xs">
          <p>{player ? '可换用其他允许嵌入的视频。' : '暂时无法识别这个链接。粘贴 B 站完整视频链接或 BV 号即可在这里播放。'}</p>
          <div className="flex gap-2">
            <input aria-label="站内视频地址" className="ui-input rounded-lg px-2 py-2 flex-1 min-w-0" placeholder="BV 号或完整视频链接"
              value={manual} onChange={e => setManual(e.target.value)} />
            <button disabled={!replacement} className="ui-btn-accent rounded-lg px-3 disabled:opacity-40"
              onClick={() => { setPlayer(replacement); setEdit(false); setManual('') }}>播放</button>
          </div>
        </div>
      )}
    </>
  )
}
