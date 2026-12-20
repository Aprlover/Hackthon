/** Only build iframe URLs for known players. No arbitrary web pages in the app WebView. */
export function teaVideoLink(text: string): string {
  const raw = text.trim()
  if (/^(BV[a-zA-Z0-9]{10}|av\d+)$/i.test(raw)) return 'https://www.bilibili.com/video/' + raw
  const shared = raw.match(/https?:\/\/(?:b23\.tv|bili2233\.cn|(?:[\w-]+\.)*bilibili\.com)\/[^\s，。！【】]+/i)
  return shared?.[0] || raw
}

export function shortBiliCode(text?: string): string | undefined {
  if (!text) return
  return teaVideoLink(text).match(/^https?:\/\/(?:b23\.tv|bili2233\.cn)\/([A-Za-z0-9_-]{2,32})(?:[/?#]|$)/i)?.[1]
}

// Legacy short links already shared in the course feed. Browsers cannot always
// inspect Bilibili's cross-origin redirect, so keep verified public part IDs.
const courseLinks = new Map([
  ['tEWIJZ1', 'https://www.bilibili.com/video/BV193JS62EPF?p=23'],
])

export function teaPlayerUrl(text?: string): string | undefined {
  if (!text) return
  try {
    const url = new URL(courseLinks.get(shortBiliCode(text) || '') || teaVideoLink(text))
    if (!['https:', 'http:'].includes(url.protocol)) return
    if (/(^|\.)bilibili\.com$/i.test(url.hostname)) {
      const id = url.pathname.match(/\/video\/(BV[a-zA-Z0-9]{10}|av\d+)(?:\/|$)/i)?.[1]
      const bv = id || url.searchParams.get('bvid') || ''
      const aid = id?.match(/^av(\d+)$/i)?.[1] || url.searchParams.get('aid') || ''
      const key = /^BV[a-zA-Z0-9]{10}$/i.test(bv) ? 'bvid=BV' + bv.slice(2) : /^\d+$/.test(aid) ? 'aid=' + aid : ''
      if (!key) return
      const part = url.searchParams.get('p') || url.searchParams.get('page') || ''
      return 'https://player.bilibili.com/player.html?' + key + '&page=' + (/^[1-9]\d{0,4}$/.test(part) ? part : '1') + '&danmaku=0&autoplay=1'
    }
    if (/^(?:(?:www|m)\.)?youtube\.com$|^youtu\.be$/i.test(url.hostname)) {
      const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) :
        url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1]
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return 'https://www.youtube-nocookie.com/embed/' + id
    }
    if (url.hostname === 'v.qq.com') {
      const id = url.pathname.match(/\/(\w{11})\.html$/)?.[1]
      if (id) return 'https://v.qq.com/txp/iframe/player.html?vid=' + id
    }
  } catch { return }
}
