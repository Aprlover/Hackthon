import type { ProblemType, ProfileSummary, WrongNotebookItem } from '../types'
import type {
  BattleHistoryRecord,
  CrossSubjectLabRecord,
  LabExperimentRecord,
} from './v5LearningStore'

const TOPIC_LABELS: Record<ProblemType, string> = {
  derivative: '一阶求导与链式法则',
  higher_derivative: '高阶导数推演',
  extrema: '单调区间与极值判别',
  inflection: '曲线凹凸与拐点',
  definite_integral: '定积分与有向面积',
  indefinite_integral: '不定积分与原函数族',
  limit: '未定式极限与洛必达',
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export interface DiagnosisReportInput {
  profile: ProfileSummary | null
  wrongNotebook: WrongNotebookItem[]
  battleHistory: BattleHistoryRecord[]
  labRecords: LabExperimentRecord[]
  crossLabs: CrossSubjectLabRecord[]
  cityRepairPct: number
  achievements?: {
    unlocked: Array<{ name: string; titleReward: string; tier: string; unlockedAt: string }>
    totalCount: number
    equippedTitle?: string | null
  }
}

/**
 * Generates and downloads a self-contained printable A4 HTML Personal Learning Diagnosis Report.
 * Works seamlessly across Desktop browsers, Mobile Safari/Chrome, and Capacitor Android APK WebView
 * without triggering blocked window.open() popups.
 */
export function exportPersonalDiagnosisReport(input: DiagnosisReportInput): string {
  const nowStr = new Date().toLocaleString('zh-CN')
  const solvedCount = input.profile?.totalProblemsSolved ?? 0
  const activeMistakes = input.wrongNotebook.filter((w) => w.redMark)
  const clearedMistakes = input.wrongNotebook.filter((w) => !w.redMark)
  const totalMistakes = input.wrongNotebook.length
  const redClearRate = totalMistakes > 0 ? Math.round((clearedMistakes.length / totalMistakes) * 100) : 100
  const masteryPct = Math.min(100, Math.round((solvedCount / Math.max(1, solvedCount + activeMistakes.length)) * 100))

  const topicRows = (Object.keys(TOPIC_LABELS) as ProblemType[])
    .map((topic) => {
      const solved = input.profile?.specimenCabinet?.[topic] || 0
      const red = activeMistakes.filter((w) => w.problemType === topic).length
      const pct = solved + red > 0 ? Math.round((solved / (solved + red)) * 100) : 0
      const color = red > 0 ? '#d97706' : solved > 0 ? '#0d9488' : '#94a3b8'
      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${TOPIC_LABELS[topic]}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${solved}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:center;color:${red > 0 ? '#b45309' : '#059669'};">${red}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;width:40%;">
            <div style="background:#f1f5f9;height:8px;border-radius:999px;overflow:hidden;">
              <div style="background:${color};height:100%;width:${solved > 0 ? Math.max(10, pct) : 0}%;"></div>
            </div>
          </td>
        </tr>`
    })
    .join('')

  const weakTopics = (Object.keys(TOPIC_LABELS) as ProblemType[])
    .filter((t) => activeMistakes.some((w) => w.problemType === t))
    .map((t) => TOPIC_LABELS[t])

  const adviceText =
    weakTopics.length > 0
      ? `优先针对存在待消红印的模块（${weakTopics.join('、')}）回看原创微教材红黑对照表，并重新完成对应 SymPy 实证巩固局。`
      : '当前已攻克题型未发现残留红印，建议继续推进剩余高数章节或在其余八大学科视觉交互小游戏中检验跨学科迁移能力。'

  const battleItems =
    input.battleHistory.length > 0
      ? input.battleHistory
          .slice(0, 6)
          .map(
            (b) =>
              `<li style="margin:4px 0;"><strong>${esc(b.title)}</strong>（${esc(b.createdAt)} · ${b.totalProblems} 题 · 最高连击 ${b.maxCombo} · ${'★'.repeat(b.stars)}）</li>`,
          )
          .join('')
      : '<li style="color:#64748b;">暂无已完成战局记录（完成任意 3D 棋局或拍照作业局后自动归档）。</li>'

  const labItems = [
    ...input.labRecords.slice(0, 4).map(
      (l) =>
        `<li style="margin:4px 0;"><strong>[物理实感实验]</strong> ${esc(l.polySummary)}（${esc(l.createdAt)} · 峰值加速度 a_max=${l.peakA.toFixed(1)} · 净位移=${l.totalDisp.toFixed(2)}m）</li>`,
    ),
    ...input.crossLabs.map(
      (c) =>
        `<li style="margin:4px 0;"><strong>[${esc(c.subject)}实证原型]</strong> ${esc(c.title)}（${esc(c.createdAt)} · 通过 ${c.passedCount}/${c.totalCount} · ${esc(c.summary)}）</li>`,
    ),
  ].join('') || '<li style="color:#64748b;">暂无物理传感或跨学科实证实验记录。</li>'

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>数理棋局 · 个人学情诊断与实证成长报告</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0f172a; background: #ffffff; max-width: 820px; margin: 0 auto; padding: 24px; line-height: 1.65; }
  .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  .badge { display: inline-block; font-size: 11px; font-weight: 700; color: #0e7490; background: #ecfeff; border: 1px solid #a5f3fc; padding: 2px 8px; border-radius: 999px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0 20px; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
  .kpi-val { font-size: 22px; font-weight: 800; color: #0f172a; margin-top: 2px; }
  .kpi-lbl { font-size: 11px; color: #475569; }
  h2 { font-size: 15px; margin: 20px 0 8px; padding-left: 8px; border-left: 3px solid #0891b2; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { text-align: left; padding: 8px 10px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; font-size: 12px; }
  .notice { margin-top: 22px; padding: 12px 14px; border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a; font-size: 11.5px; color: #92400e; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <span class="badge">数理棋局 · 万象裂陆 · 个人学情诊断报告</span>
      <h1 style="margin:6px 0 2px;font-size:20px;">一元微积分与跨学科实证学习档案</h1>
      <div style="font-size:12px;color:#475569;">导出时间：${esc(nowStr)} · 阿克西姆实证修复度：${input.cityRepairPct}%</div>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:7px 14px;border-radius:8px;border:none;background:#0891b2;color:#fff;font-weight:700;cursor:pointer;">打印 / 存为 PDF</button>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-lbl">已攻克微积分题数</div><div class="kpi-val">${solvedCount}</div></div>
    <div class="kpi"><div class="kpi-lbl">核心题型掌握率</div><div class="kpi-val" style="color:#0891b2;">${masteryPct}%</div></div>
    <div class="kpi"><div class="kpi-lbl">待复盘红印 / 消印率</div><div class="kpi-val" style="color:${activeMistakes.length > 0 ? '#d97706' : '#059669'};">${activeMistakes.length} / ${redClearRate}%</div></div>
    <div class="kpi"><div class="kpi-lbl">实感与跨学科实验</div><div class="kpi-val">${input.labRecords.length + input.crossLabs.length} 次</div></div>
  </div>

  <h2>一、7 大微积分题型能力分布（SymPy 符号验算统计）</h2>
  <table>
    <thead>
      <tr>
        <th>微积分题型</th>
        <th style="text-align:center;">已攻克</th>
        <th style="text-align:center;">待消红印</th>
        <th>掌握进度</th>
      </tr>
    </thead>
    <tbody>${topicRows}</tbody>
  </table>

  <h2>二、靶向复习建议（辅助参考）</h2>
  <p style="font-size:13px;background:#f0fdfa;border:1px solid #99f6e4;padding:10px 12px;border-radius:8px;margin:0;">
    ${esc(adviceText)}
  </p>

  <h2>三、近期实证棋局过程轨迹</h2>
  <ul style="font-size:12.5px;padding-left:18px;">${battleItems}</ul>

  <h2>四、物理传感与八大学科视觉交互小游戏实证记录</h2>
  <ul style="font-size:12.5px;padding-left:18px;">${labItems}</ul>

  ${
    input.achievements
      ? `<h2>五、秩序勋章墙与荣誉称号（已解锁 ${input.achievements.unlocked.length}/${input.achievements.totalCount}${input.achievements.equippedTitle ? ` · 当前佩戴「${esc(input.achievements.equippedTitle)}」` : ''}）</h2>
  <ul style="font-size:12.5px;padding-left:18px;">${
    input.achievements.unlocked.length > 0
      ? input.achievements.unlocked
          .map(
            (a) =>
              `<li style="margin:4px 0;"><strong>${esc(a.name)}</strong>（称号：${esc(a.titleReward)} · ${esc(a.unlockedAt)}）</li>`,
          )
          .join('')
      : '<li style="color:#64748b;">暂未解锁勋章，完成学科实操、备考打卡或工坊创作即可点亮！</li>'
  }</ul>`
      : ''
  }

  <div class="notice">
    <strong>合规与核验声明：</strong>本报告中的数学正确性由 SymPy 符号计算引擎独立验算；学习建议仅作个人复习与师生讲评参考，须经师生核验，不作为课程成绩或考核唯一依据。报告全程不采集个人姓名、学号或敏感隐私原图。
  </div>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `数理棋局-个人学情诊断报告-${stamp}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return a.download
}
