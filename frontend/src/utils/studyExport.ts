import { ORIGINAL_TEXTBOOK_CARDS } from '../data/v4DemoStore'
import type { ProblemType, VerifyQueueItem, WrongNotebookItem } from '../types'

const TYPE_LABELS: Record<ProblemType, string> = {
  derivative: '求导与链式法则',
  extrema: '单调性与极值',
  inflection: '凹凸与拐点',
  definite_integral: '定积分计算',
}

export interface EbbinghausStage {
  label: string
  nextDays: number
  urgency: 'today' | 'soon' | 'scheduled'
}

export function getEbbinghausStage(item: WrongNotebookItem): EbbinghausStage {
  if (!item.redMark) {
    return { label: 'Day 7 巩固', nextDays: 7, urgency: 'scheduled' }
  }
  const created = Date.parse(item.createdAt)
  if (Number.isNaN(created)) {
    return { label: 'Day 1 必复盘', nextDays: 1, urgency: 'today' }
  }
  const diffDays = Math.floor((Date.now() - created) / (1000 * 60 * 60 * 24))
  if (diffDays <= 1) return { label: 'Day 1 遗忘临界', nextDays: 1, urgency: 'today' }
  if (diffDays <= 3) return { label: 'Day 3 巩固复盘', nextDays: 3, urgency: 'soon' }
  return { label: 'Day 7 长时巩固', nextDays: 7, urgency: 'scheduled' }
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0')
}

function formatIcsUtc(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}00Z`
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/**
 * Generates an RFC 5545 .ics calendar file containing Day 1 / Day 3 / Day 7 Ebbinghaus
 * spaced-repetition reminders for active red-mark wrong problems.
 */
export function downloadEbbinghausIcs(items: WrongNotebookItem[]): boolean {
  const targets = items.filter((i) => i.redMark)
  const sampleList = targets.length > 0 ? targets : items.slice(0, 3)
  if (sampleList.length === 0) return false

  const now = new Date()
  const intervals = [
    { dayOffset: 1, tag: 'Day 1 首次抗遗忘复盘' },
    { dayOffset: 3, tag: 'Day 3 强化消红印复盘' },
    { dayOffset: 7, tag: 'Day 7 考前长时记忆验收' },
  ]

  const summaryTopics = Array.from(new Set(sampleList.map((i) => TYPE_LABELS[i.problemType]))).join(' / ')
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Calculus Gambit//Ebbinghaus Review//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]

  for (const iv of intervals) {
    const start = new Date(now.getTime() + iv.dayOffset * 24 * 60 * 60 * 1000)
    start.setHours(20, 0, 0, 0)
    const end = new Date(start.getTime() + 20 * 60 * 1000)
    const desc = [
      `数理棋局 · 艾宾浩斯复习计划（待消红印 ${sampleList.length} 题）`,
      `覆盖专题：${summaryTopics}`,
      ...sampleList.slice(0, 5).map((item, idx) => `${idx + 1}. ${item.stem}（SymPy: ${item.standardDisplay}）`),
    ].join('\n')

    lines.push(
      'BEGIN:VEVENT',
      `UID:axiom-ebbinghaus-d${iv.dayOffset}-${now.getTime()}@calculus-gambit`,
      `DTSTAMP:${formatIcsUtc(now)}`,
      `DTSTART:${formatIcsUtc(start)}`,
      `DTEND:${formatIcsUtc(end)}`,
      `SUMMARY:${escapeIcsText(`【数理棋局】${iv.tag}（${sampleList.length} 题）`)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      'DESCRIPTION:15 分钟后开始数理棋局红印复盘',
      'END:VALARM',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `数理棋局_艾宾浩斯复习日程_${now.toISOString().slice(0, 10)}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  return true
}

export function exportStudyGuideMarkdown(
  items: WrongNotebookItem[],
  verifyMap: Record<string, VerifyQueueItem>,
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
    '> **准确性与合规声明**：数学标准答案由 SymPy 符号计算引擎独立验算；微教材卡片为本团队 100% 原创；AI 错因解析与建议仅作学习辅助，重要结论请以教材或教师核验为准。',
    '',
    '## 一、关联原创微教材速览',
    '',
    ...cards.flatMap((c) => [
      `### ${c.chapterNo}. ${c.title}（${c.theoremName}）`,
      `- **核心公式**：\`${c.formulaLatex}\``,
      `- **直观理解**：${c.intuition}`,
      `- **三步法**：${c.steps.join(' -> ')}`,
      `- **高频陷阱**：${c.redTrapTitle}`,
      '',
    ]),
    '## 二、个人错题与 SymPy 验算清单',
    '',
  ]

  if (items.length === 0) {
    md.push('当前暂无错题红印，继续保持！')
  } else {
    items.forEach((item, idx) => {
      const v = verifyMap[item.entryId]
      md.push(
        `### ${idx + 1}. [${TYPE_LABELS[item.problemType]}] ${item.stem}`,
        `- **状态**：${item.redMark ? '待消红印' : '已复盘消印'}（${getEbbinghausStage(item).label}）`,
        `- **SymPy 验算结果**：\`${item.standardDisplay}\``,
        `- **错因记录**：${item.reason}`,
      )
      if (v?.status === 'verified') {
        md.push(`- **教师已核验批注**：${v.teacherComment || '已核验无误'}`)
      } else if (v?.status === 'pending') {
        md.push(`- **教师核验状态**：已提交疑问（“${v.studentQuestion}”），待教师批注`)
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
 * Opens a clean pure-white A4 printable study guide window (Save as PDF or Print).
 */
export function openPrintableA4Guide(
  items: WrongNotebookItem[],
  verifyMap: Record<string, VerifyQueueItem>,
): boolean {
  const win = window.open('', '_blank', 'width=900,height=1050')
  if (!win) return false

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
        <p class="intuition">${escapeHtml(c.intuition)}</p>
        <ol class="steps">${c.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
        <div class="trap"><strong>易错警示：</strong>${escapeHtml(c.redTrapTitle)}</div>
      </div>`,
    )
    .join('')

  const itemsHtml =
    items.length === 0
      ? '<p class="muted">当前暂无错题记录，本讲义仅附带原创微教材速查卡。</p>'
      : items
          .map((item, idx) => {
            const v = verifyMap[item.entryId]
            const verifyHtml =
              v?.status === 'verified'
                ? `<div class="verified">✓ 教师已核验批注：${escapeHtml(v.teacherComment || '结论核验无误')}</div>`
                : v?.status === 'pending'
                  ? `<div class="pending">待教师核验 · 学生提问：${escapeHtml(v.studentQuestion)}</div>`
                  : ''
            return `
            <div class="item">
              <div class="item-top">
                <span class="idx">#${idx + 1}</span>
                <span class="tag">${escapeHtml(TYPE_LABELS[item.problemType])}</span>
                <span class="status ${item.redMark ? 'red' : 'ok'}">${item.redMark ? '待消红印' : '已复盘'}</span>
                <span class="ebbinghaus">${escapeHtml(getEbbinghausStage(item).label)}</span>
              </div>
              <div class="stem">${escapeHtml(item.stem)}</div>
              <div class="meta"><strong>SymPy 验算正解：</strong><code>${escapeHtml(item.standardDisplay)}</code> &nbsp;|&nbsp; <strong>记录：</strong>${escapeHtml(item.reason)}</div>
              ${verifyHtml}
            </div>`
          })
          .join('')

  win.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>数理棋局 · 个人错题微讲义（A4 打印版）</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; color: #111827; background: #fff; margin: 0; padding: 24px; line-height: 1.55; }
    .sheet { max-width: 780px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { font-size: 20px; margin: 0; }
    .sub { font-size: 12px; color: #6b7280; margin-top: 4px; }
    .actions { display: flex; gap: 8px; }
    .btn { padding: 7px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #111827; color: #fff; font-size: 12px; cursor: pointer; font-weight: 600; }
    .btn.secondary { background: #fff; color: #111827; }
    .notice { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; color: #475569; margin-bottom: 18px; }
    h2 { font-size: 15px; margin: 18px 0 10px; border-left: 3px solid #6346f5; padding-left: 8px; }
    .card, .item { border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; page-break-inside: avoid; }
    .card-head { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 6px; font-size: 13px; }
    .badge { background: #eef2ff; color: #4f46e5; padding: 2px 7px; border-radius: 6px; font-weight: 700; font-size: 11px; }
    .intuition { font-size: 12px; color: #374151; margin: 4px 0 8px; }
    .steps { margin: 0 0 8px 18px; padding: 0; font-size: 12px; color: #374151; }
    .trap { font-size: 12px; color: #b91c1c; background: #fef2f2; padding: 6px 8px; border-radius: 6px; }
    .item-top { display: flex; gap: 6px; align-items: center; margin-bottom: 6px; font-size: 11px; flex-wrap: wrap; }
    .idx { font-weight: 700; }
    .tag { background: #f3f4f6; padding: 2px 7px; border-radius: 6px; }
    .status.red { background: #fef2f2; color: #b91c1c; padding: 2px 7px; border-radius: 6px; font-weight: 600; }
    .status.ok { background: #ecfdf5; color: #047857; padding: 2px 7px; border-radius: 6px; font-weight: 600; }
    .ebbinghaus { background: #eff6ff; color: #1d4ed8; padding: 2px 7px; border-radius: 6px; }
    .stem { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    .meta { font-size: 12px; color: #4b5563; }
    code { background: #f3f4f6; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, SFMono-Regular, monospace; }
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
        <h1>数理棋局 · 个人错题微讲义（A4 打印版）</h1>
        <div class="sub">生成日期：${escapeHtml(dateStr)} · 浙理 AI 校园黑客大赛（赛题一）原创教学输出</div>
      </div>
      <div class="actions no-print">
        <button class="btn" onclick="window.print()">打印 / 另存为 PDF</button>
        <button class="btn secondary" onclick="window.close()">关闭</button>
      </div>
    </header>
    <div class="notice">
      <strong>准确性与合规说明：</strong>本讲义数学标准答案由 SymPy 符号引擎独立验算，原创微教材卡片零盗版教材引用；AI 错因推测与讲解须经师生核验。
    </div>
    <h2>一、关联原创微教材卡片</h2>
    ${cardsHtml}
    <h2>二、错题红印与复盘清单（含艾宾浩斯节奏）</h2>
    ${itemsHtml}
  </div>
</body>
</html>`)
  win.document.close()
  return true
}
