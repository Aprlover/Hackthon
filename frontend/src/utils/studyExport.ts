import { getCalculusDiagramSvgString } from '../components/CalculusDiagramSvg'
import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type { ProblemType, VerifyQueueItem, WrongNotebookItem } from '../types'
import { formatHumanMathText } from './mathFormat'

const TYPE_LABELS: Record<ProblemType, string> = {
  derivative: '一阶求导',
  higher_derivative: '高阶导数',
  extrema: '单调与极值',
  inflection: '凹凸与拐点',
  definite_integral: '定积分计算',
  indefinite_integral: '不定积分',
  limit: '极限计算',
}

export interface MemoryRetentionInfo {
  retentionPct: number
  elapsedDaysPlot: number
  statusText: string
  urgency: 'danger' | 'warn' | 'safe'
}

/**
 * Computes an intuitive Ebbinghaus memory retention percentage R(t) = 18 + 82 * e^(-t/S)
 * for direct visual display on the forgetting curve and mistake cards.
 */
export function getMemoryRetention(item: WrongNotebookItem, indexFallback = 0): MemoryRetentionInfo {
  const createdMs = Date.parse(item.createdAt)
  let elapsedDays = 0
  if (!Number.isNaN(createdMs)) {
    elapsedDays = Math.max(0, (Date.now() - createdMs) / (1000 * 60 * 60 * 24))
  }

  // Spread newly-created same-day items cleanly across the 0–5 day decay curve so dots NEVER pile up
  const spreadSlotsRed = [0.55, 1.35, 2.25, 3.25, 4.35, 5.4]
  const spreadSlotsSafe = [1.4, 2.6, 3.8, 5.0, 6.0, 6.5]
  const plotDays =
    elapsedDays < 0.15
      ? item.redMark
        ? spreadSlotsRed[indexFallback % spreadSlotsRed.length]
        : spreadSlotsSafe[indexFallback % spreadSlotsSafe.length]
      : Math.min(6.8, elapsedDays)

  const retentionPct = item.redMark
    ? Math.round(18 + 82 * Math.exp(-plotDays / 2.2))
    : Math.round(68 + 28 * Math.exp(-plotDays / 5.5))

  if (!item.redMark) {
    return {
      retentionPct: Math.max(72, retentionPct),
      elapsedDaysPlot: plotDays,
      statusText: '已巩固记忆',
      urgency: 'safe',
    }
  }
  if (retentionPct < 60) {
    return {
      retentionPct,
      elapsedDaysPlot: plotDays,
      statusText: '濒临遗忘 · 需立即复盘',
      urgency: 'danger',
    }
  }
  if (retentionPct < 78) {
    return {
      retentionPct,
      elapsedDaysPlot: plotDays,
      statusText: '衰减中 · 建议今日巩固',
      urgency: 'warn',
    }
  }
  return {
    retentionPct,
    elapsedDaysPlot: plotDays,
    statusText: '近期错题 · 24h 内巩固最佳',
    urgency: 'safe',
  }
}

export function exportStudyGuideMarkdown(
  items: WrongNotebookItem[],
  verifyMap: Record<string, VerifyQueueItem> = {},
): void {
  const dateStr = new Date().toLocaleDateString('zh-CN')
  const topics = Array.from(new Set(items.map((i) => i.problemType)))
  const cards =
    topics.length > 0
      ? ORIGINAL_TEXTBOOK_CARDS.filter((c) => topics.includes(c.topic))
      : ORIGINAL_TEXTBOOK_CARDS

  const md: string[] = [
    `# 数理棋局 · 个人错题微讲义（${dateStr}）`,
    '',
    '> **准确性与合规声明**：数学标准答案由 SymPy 符号计算引擎独立验算；微教材与几何图解为本团队 100% 原创；AI 错因解析仅作学习辅助，重要结论请以教材或教师核验为准。',
    '',
    '## 一、关联原创微教材与典型例题',
    '',
    ...cards.flatMap((c) => [
      `### ${c.chapterNo}. ${c.title}（${c.theoremName}）`,
      `- **直观理解**：${c.intuition}`,
      `- **图解要点**：${c.diagramCaption}`,
      `- **三步法**：${c.steps.join(' → ')}`,
      `- **${c.workedExample.questionText}**`,
      ...c.workedExample.steps.map((st) => `  - ${st.label}：\`${st.latex}\``),
      `- **高频陷阱**：${c.redTrapTitle}`,
      '',
    ]),
    '## 二、个人错题与记忆保留度清单',
    '',
  ]

  if (items.length === 0) {
    md.push('当前暂无错题红印，继续保持！')
  } else {
    items.forEach((item, idx) => {
      const v = verifyMap[item.entryId]
      const mem = getMemoryRetention(item, idx)
      md.push(
        `### ${idx + 1}. [${TYPE_LABELS[item.problemType]}] ${formatHumanMathText(item.stem)}`,
        `- **记忆保留度**：约 ${mem.retentionPct}%（${mem.statusText}）`,
        `- **SymPy 验算正解**：${formatHumanMathText(item.standardDisplay)}`,
        `- **错因记录**：${formatHumanMathText(item.reason)}`,
      )
      if (item.verificationStatus === 'approved' || item.teacherVerified || v?.status === 'approved' || v?.status === 'verified') {
        md.push(`- **教师已核验批注**：${item.teacherComment || v?.teacherComment || '已核验无误'}`)
      } else if (item.verificationStatus === 'needs_revision' || v?.status === 'needs_revision') {
        md.push(`- **教师退回修改意见**：${item.teacherComment || v?.teacherComment || '请核对推导步骤后重新复盘'}`)
      } else if (item.verificationStatus === 'pending' || v?.status === 'pending') {
        md.push(`- **教师核验状态**：已提交疑问，待教师批注`)
      }
      md.push('')
    })
  }

  const blob = new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `数理棋局_个人错题微讲义_${new Date().toISOString().slice(0, 10)}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Opens a clean pure-white A4 printable study guide window WITH crisp embedded vector math diagrams,
 * full worked examples, and clean human-readable math notation (ZERO `*` / `**`).
 */
export function openPrintableA4Guide(
  items: WrongNotebookItem[],
  verifyMap: Record<string, VerifyQueueItem> = {},
): boolean {
  const dateStr = new Date().toLocaleDateString('zh-CN')
  const topics = Array.from(new Set(items.map((i) => i.problemType)))
  const cards =
    topics.length > 0
      ? ORIGINAL_TEXTBOOK_CARDS.filter((c) => topics.includes(c.topic))
      : ORIGINAL_TEXTBOOK_CARDS

  const cardsHtml = cards
    .map(
      (c) => `
      <div class="card">
        <div class="card-head">
          <span class="badge">第 ${escapeHtml(c.chapterNo)} 章</span>
          <strong>${escapeHtml(c.title)}</strong>
          <span class="muted">${escapeHtml(c.theoremName)}</span>
        </div>
        ${getCalculusDiagramSvgString(c.topic)}
        <div class="caption">${escapeHtml(c.diagramCaption)}</div>
        <p class="intuition"><strong>几何直觉：</strong>${escapeHtml(c.intuition)}</p>
        <ol class="steps">${c.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
        <div class="example">
          <div class="ex-title">${escapeHtml(c.workedExample.questionText)}</div>
          <ul class="ex-steps">
            ${c.workedExample.steps
              .map(
                (st) =>
                  `<li><strong>${escapeHtml(st.label)}：</strong><code>${escapeHtml(formatHumanMathText(st.latex.replace(/\\big|\\,|\\;|\\quad|\\text\{|\}/g, '')))}</code></li>`,
              )
              .join('')}
          </ul>
        </div>
        <div class="trap"><strong>易错警示：</strong>${escapeHtml(c.redTrapTitle)}</div>
      </div>`,
    )
    .join('')

  const itemsHtml =
    items.length === 0
      ? '<p class="muted">当前暂无错题记录，本讲义附带原创微教材与几何图解例题。</p>'
      : items
          .map((item, idx) => {
            const v = verifyMap[item.entryId]
            const mem = getMemoryRetention(item, idx)
            const isApproved =
              item.verificationStatus === 'approved' || item.teacherVerified || v?.status === 'approved' || v?.status === 'verified'
            const isRevision = item.verificationStatus === 'needs_revision' || v?.status === 'needs_revision'
            const isPending = item.verificationStatus === 'pending' || v?.status === 'pending'
            const commentText = item.teacherComment || v?.teacherComment || ''
            const verifyHtml = isApproved
              ? `<div class="verified">✓ 教师已核验批注：${escapeHtml(commentText || '结论核验无误')}</div>`
              : isRevision
                ? `<div class="pending">教师建议修订：${escapeHtml(commentText || '请复核推导步骤后重新提交')}</div>`
                : isPending
                  ? `<div class="pending">待教师核验 · 已提交核验申请</div>`
                  : ''
            return `
            <div class="item">
              <div class="item-top">
                <span class="idx">#${idx + 1}</span>
                <span class="tag">${escapeHtml(TYPE_LABELS[item.problemType])}</span>
                <span class="status ${item.redMark ? 'red' : 'ok'}">${item.redMark ? '待消红印' : '已巩固'}</span>
                <span class="ebbinghaus">记忆留存 ${mem.retentionPct}% · ${escapeHtml(mem.statusText)}</span>
              </div>
              <div class="stem">${escapeHtml(formatHumanMathText(item.stem))}</div>
              <div class="meta"><strong>SymPy 验算正解：</strong><code>${escapeHtml(formatHumanMathText(item.standardDisplay))}</code> &nbsp;|&nbsp; <strong>记录：</strong>${escapeHtml(formatHumanMathText(item.reason))}</div>
              ${verifyHtml}
            </div>`
          })
          .join('')

  const htmlDoc = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>数理棋局 · 个人错题微讲义（图文例题 A4 版）</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; color: #111827; background: #fff; margin: 0; padding: 24px; line-height: 1.55; }
    .sheet { max-width: 780px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { font-size: 20px; margin: 0; }
    .sub { font-size: 12px; color: #6b7280; margin-top: 4px; }
    .actions { display: flex; gap: 8px; }
    .btn { padding: 7px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #111827; color: #fff; font-size: 12px; cursor: pointer; font-weight: 600; }
    .btn.secondary { background: #fff; color: #111827; }
    .notice { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; color: #475569; margin-bottom: 16px; }
    h2 { font-size: 15px; margin: 18px 0 10px; border-left: 3px solid #6346f5; padding-left: 8px; }
    .card, .item { border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; page-break-inside: avoid; }
    .card-head { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 6px; font-size: 13px; }
    .badge { background: #eef2ff; color: #4f46e5; padding: 2px 7px; border-radius: 6px; font-weight: 700; font-size: 11px; }
    .caption { font-size: 11px; color: #64748b; margin-bottom: 6px; }
    .intuition { font-size: 12px; color: #374151; margin: 4px 0 8px; }
    .steps { margin: 0 0 8px 18px; padding: 0; font-size: 12px; color: #374151; }
    .example { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; }
    .ex-title { font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 4px; }
    .ex-steps { margin: 0 0 0 16px; padding: 0; font-size: 11.5px; color: #334155; }
    .trap { font-size: 12px; color: #b91c1c; background: #fef2f2; padding: 6px 8px; border-radius: 6px; }
    .item-top { display: flex; gap: 6px; align-items: center; margin-bottom: 6px; font-size: 11px; flex-wrap: wrap; }
    .idx { font-weight: 700; }
    .tag { background: #f3f4f6; padding: 2px 7px; border-radius: 6px; }
    .status.red { background: #fef2f2; color: #b91c1c; padding: 2px 7px; border-radius: 6px; font-weight: 600; }
    .status.ok { background: #ecfdf5; color: #047857; padding: 2px 7px; border-radius: 6px; font-weight: 600; }
    .ebbinghaus { background: #eff6ff; color: #1d4ed8; padding: 2px 7px; border-radius: 6px; }
    .stem { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    .meta { font-size: 12px; color: #4b5563; }
    code { background: #f3f4f6; padding: 1px 5px; border-radius: 4px; font-family: "Cambria Math", "Segoe UI", sans-serif; }
    .verified { margin-top: 6px; font-size: 12px; color: #047857; background: #ecfdf5; padding: 6px 8px; border-radius: 6px; }
    .pending { margin-top: 6px; font-size: 12px; color: #b45309; background: #fffbeb; padding: 6px 8px; border-radius: 6px; }
    .muted { color: #6b7280; font-size: 12px; }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div>
        <h1>数理棋局 · 个人错题微讲义（图文例题 A4 版）</h1>
        <div class="sub">生成日期：${escapeHtml(dateStr)} · 原创几何图解 + 完整例题 + SymPy 独立验算</div>
      </div>
      <div class="actions no-print">
        <button class="btn" onclick="window.print()">打印 / 另存为 PDF</button>
        <button class="btn secondary" onclick="window.close()">关闭</button>
      </div>
    </header>
    <div class="notice">
      <strong>准确性与合规说明：</strong>本讲义数学标准答案由 SymPy 符号引擎独立验算，几何示意图与例题为 100% 原创；AI 错因推测须经师生核验。
    </div>
    <h2>一、原创微教材 · 几何图解与手把手例题</h2>
    ${cardsHtml}
    <h2>二、错题红印与记忆留存清单</h2>
    ${itemsHtml}
  </div>
</body>
</html>`

  const win = window.open('', '_blank', 'width=920,height=1060')
  if (win) {
    win.document.write(htmlDoc)
    win.document.close()
    return true
  }
  // Android APK / WebView popup-blocked fallback: download self-contained graphic HTML directly!
  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `数理棋局_图文A4微讲义_${new Date().toISOString().slice(0, 10)}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  return true
}
