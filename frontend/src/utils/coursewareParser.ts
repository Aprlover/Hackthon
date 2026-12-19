/**
 * Multi-Format Browser-Side Courseware Parser (Req 6 — 支持 .pptx / .pdf / .docx / .md / .txt / 图片)
 * Uses dynamic `import()` lazy loading for `jszip` and `pdfjs-dist` (with local Vite `?url` worker,
 * ZERO external CDN dependency) so the main app bundle stays lightweight!
 */

export type CoursewareFileKind = 'pptx' | 'pdf' | 'docx' | 'md' | 'txt' | 'image' | 'text'

export interface ParsedCoursewareResult {
  fileName: string
  fileKind: CoursewareFileKind
  pageCount: number
  rawText: string
  sections: Array<{ heading: string; body: string }>
  imageDataUrl?: string
  warning?: string
}

const MAX_FILE_BYTES = 30 * 1024 * 1024 // 30 MB guard

export function detectCoursewareKind(file: File): CoursewareFileKind | null {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.pptx')) return 'pptx'
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf'
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md'
  if (lower.endsWith('.txt') || file.type === 'text/plain') return 'txt'
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(lower)) return 'image'
  return null
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => resolve(String(reader.result || ''))
    reader.readAsDataURL(file)
  })
}

async function parsePptxFile(file: File, onProgress?: (pct: number, label: string) => void): Promise<ParsedCoursewareResult> {
  onProgress?.(18, '正在按需加载 PPTX 解析引擎...')
  const JSZip = (await import('jszip')).default
  const buf = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(buf)

  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0)
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0)
      return na - nb
    })

  if (slideNames.length === 0) {
    throw new Error('未在 PPTX 压缩包中找到幻灯片正文（仅支持标准 .pptx，旧版 .ppt 请先另存为 .pptx 或 PDF）。')
  }

  const parser = new DOMParser()
  const sections: Array<{ heading: string; body: string }> = []
  const chunks: string[] = []

  for (let i = 0; i < slideNames.length; i++) {
    onProgress?.(25 + Math.round(((i + 1) / slideNames.length) * 65), `正在解析第 ${i + 1}/${slideNames.length} 页幻灯片...`)
    const xmlStr = await zip.files[slideNames[i]].async('string')
    const doc = parser.parseFromString(xmlStr, 'application/xml')
    // Extract all DrawingML text runs (<a:t>) grouped by paragraph (<a:p>)
    const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'))
    const lines: string[] = []
    paragraphs.forEach((p) => {
      const runs = Array.from(p.getElementsByTagNameNS('*', 't'))
        .map((node) => node.textContent || '')
        .join('')
        .trim()
      if (runs) lines.push(runs)
    })
    if (lines.length > 0) {
      const heading = lines[0].slice(0, 48)
      const body = lines.slice(1).join('\n') || lines[0]
      sections.push({ heading: `P${i + 1} · ${heading}`, body })
      chunks.push(`【第 ${i + 1} 页】${lines.join('\n')}`)
    }
  }

  const rawText = chunks.join('\n\n').trim()
  if (!rawText) {
    return {
      fileName: file.name,
      fileKind: 'pptx',
      pageCount: slideNames.length,
      rawText: '',
      sections: [],
      warning: '该 PPTX 幻灯片主要为纯图片内容，未能提取出文字；可在下方补充文字要点或导出图片后使用视觉识图。',
    }
  }

  return {
    fileName: file.name,
    fileKind: 'pptx',
    pageCount: slideNames.length,
    rawText: rawText.slice(0, 28000),
    sections,
  }
}

async function parseDocxFile(file: File, onProgress?: (pct: number, label: string) => void): Promise<ParsedCoursewareResult> {
  onProgress?.(20, '正在按需加载 DOCX 解析引擎...')
  const JSZip = (await import('jszip')).default
  const buf = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(buf)
  const docEntry = zip.files['word/document.xml']
  if (!docEntry) {
    throw new Error('未找到 Word 正文（仅支持标准 .docx，旧版 .doc 请另存为 .docx 或 PDF）。')
  }
  onProgress?.(60, '正在提取文档段落与标题...')
  const xmlStr = await docEntry.async('string')
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlStr, 'application/xml')
  const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'))
  const lines: string[] = []
  paragraphs.forEach((p) => {
    const text = Array.from(p.getElementsByTagNameNS('*', 't'))
      .map((t) => t.textContent || '')
      .join('')
      .trim()
    if (text) lines.push(text)
  })

  const rawText = lines.join('\n').trim()
  const sections: Array<{ heading: string; body: string }> = []
  for (let i = 0; i < lines.length; i += 6) {
    const slice = lines.slice(i, i + 6)
    sections.push({
      heading: slice[0].slice(0, 44),
      body: slice.join('\n'),
    })
  }

  return {
    fileName: file.name,
    fileKind: 'docx',
    pageCount: Math.max(1, Math.ceil(lines.length / 24)),
    rawText: rawText.slice(0, 28000),
    sections: sections.slice(0, 16),
    warning: rawText ? undefined : '文档正文为空或仅包含扫描图片。',
  }
}

async function parsePdfFile(file: File, onProgress?: (pct: number, label: string) => void): Promise<ParsedCoursewareResult> {
  onProgress?.(16, '正在加载本地 PDF 引擎（离线可用，零外部 CDN）...')
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default

  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjsLib.getDocument({ data })
  const pdf = await loadingTask.promise
  const maxPages = Math.min(pdf.numPages, 40)
  const sections: Array<{ heading: string; body: string }> = []
  const chunks: string[] = []

  for (let p = 1; p <= maxPages; p++) {
    onProgress?.(22 + Math.round((p / maxPages) * 70), `正在解析 PDF 第 ${p}/${maxPages} 页...`)
    const page = await pdf.getPage(p)
    const content = await page.getTextContent()
    const strings = content.items
      .map((item) => ('str' in item ? String(item.str) : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (strings) {
      sections.push({
        heading: `第 ${p} 页`,
        body: strings,
      })
      chunks.push(`【第 ${p} 页】${strings}`)
    }
  }

  const rawText = chunks.join('\n\n').trim()
  return {
    fileName: file.name,
    fileKind: 'pdf',
    pageCount: pdf.numPages,
    rawText: rawText.slice(0, 28000),
    sections: sections.slice(0, 20),
    warning:
      rawText.length < 20
        ? '该 PDF 可能是纯扫描版图片（几乎无可选文字层），建议截取关键页图片或粘贴重点文字继续提炼。'
        : pdf.numPages > 40
          ? `课件共 ${pdf.numPages} 页，已优先提取前 40 页核心内容。`
          : undefined,
  }
}

async function parsePlainTextFile(
  file: File,
  kind: 'md' | 'txt',
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedCoursewareResult> {
  onProgress?.(50, '正在读取文本讲义...')
  const text = (await file.text()).trim()
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0)
  const sections = blocks.slice(0, 16).map((b, i) => {
    const firstLine = b.split('\n')[0].replace(/^#+\s*/, '').trim()
    return {
      heading: firstLine.slice(0, 44) || `段落 ${i + 1}`,
      body: b.trim(),
    }
  })
  return {
    fileName: file.name,
    fileKind: kind,
    pageCount: Math.max(1, Math.ceil(text.length / 800)),
    rawText: text.slice(0, 28000),
    sections,
  }
}

export async function parseCoursewareFile(
  file: File,
  onProgress?: (pct: number, label: string) => void,
): Promise<ParsedCoursewareResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('课件文件超过 30 MB 上限，请拆分章节后上传。')
  }
  const kind = detectCoursewareKind(file)
  if (!kind) {
    throw new Error('暂不支持该格式。请上传 .pptx / .pdf / .docx / .md / .txt 或课件截图图片。')
  }
  if (kind === 'pptx') return parsePptxFile(file, onProgress)
  if (kind === 'docx') return parseDocxFile(file, onProgress)
  if (kind === 'pdf') return parsePdfFile(file, onProgress)
  if (kind === 'md' || kind === 'txt') return parsePlainTextFile(file, kind, onProgress)

  onProgress?.(60, '正在载入课件截图...')
  const imageDataUrl = await readFileAsDataUrl(file)
  return {
    fileName: file.name,
    fileKind: 'image',
    pageCount: 1,
    rawText: '',
    sections: [],
    imageDataUrl,
  }
}
