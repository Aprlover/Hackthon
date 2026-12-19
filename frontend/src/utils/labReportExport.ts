export interface LabSamplePoint {
  t: number
  a: number
  v: number
  s: number
}

export interface LabReportPayload {
  source: 'real' | 'simulated'
  samples: LabSamplePoint[]
  peakA: number
  peakV: number
  peakT: number
  totalDisp: number
  polySummary: string
  reflection: string
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildCurveSvg(
  samples: LabSamplePoint[],
  accessor: (p: LabSamplePoint) => number,
  color: string,
  title: string,
  unit: string,
  fillArea = false,
): string {
  const W = 420
  const H = 96
  const padX = 18
  const padY = 16
  const vals = samples.map(accessor)
  const minV = Math.min(0, ...vals)
  const maxV = Math.max(0.5, ...vals)
  const span = Math.max(0.5, maxV - minV)
  const sx = (t: number) => padX + (t / 3.0) * (W - padX * 2)
  const sy = (v: number) => H - padY - ((v - minV) / span) * (H - padY * 2)
  const zeroY = sy(0)
  const pathD = samples
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.t).toFixed(1)} ${sy(accessor(p)).toFixed(1)}`)
    .join(' ')
  const areaD =
    fillArea && samples.length > 1
      ? `${pathD} L ${sx(samples[samples.length - 1].t).toFixed(1)} ${zeroY.toFixed(1)} L ${sx(samples[0].t).toFixed(1)} ${zeroY.toFixed(1)} Z`
      : ''
  const lastVal = vals.length ? accessor(samples[samples.length - 1]).toFixed(2) : '0.00'

  return `<div class="curve-card">
    <div class="curve-head"><span style="color:${color};font-weight:700">${escapeHtml(title)}</span><span>末值 ${lastVal} ${escapeHtml(unit)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;height:88px" xmlns="http://www.w3.org/2000/svg">
      <line x1="${padX}" y1="${zeroY.toFixed(1)}" x2="${W - padX}" y2="${zeroY.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-width="1"/>
      ${areaD ? `<path d="${areaD}" fill="${color}" fill-opacity="0.16"/>` : ''}
      ${pathD ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>` : ''}
    </svg>
  </div>`
}

/**
 * Exports a self-contained HTML Lab Experiment Record Sheet (100% WebView / Android APK safe,
 * never relies on blocked window.open() popups!).
 */
export function downloadLabReportHtml(payload: LabReportPayload): void {
  const dateStr = new Date().toLocaleString('zh-CN')
  const sourceLabel = payload.source === 'real' ? '手机真机加速度计（50Hz 实时采样）' : '物理仿真手腕推停脉冲'
  const svgA = buildCurveSvg(payload.samples, (p) => p.a, '#e11d48', "加速度 a(t) = v'(t)", 'm/s²')
  const svgV = buildCurveSvg(payload.samples, (p) => p.v, '#5b46f5', '速度 v(t) = ∫a(t)dt', 'm/s')
  const svgS = buildCurveSvg(payload.samples, (p) => p.s, '#16a34a', '位移 s(t) = ∫v(t)dt（有向面积）', 'm', true)

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>数理棋局 · 物理微积分实感实验记录单</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; color: #111827; background: #ffffff; margin: 0; padding: 24px; }
    .sheet { max-width: 760px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 14px; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    .sub { font-size: 12px; color: #6b7280; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .kpi { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px; text-align: center; }
    .kpi .k { font-size: 11px; color: #6b7280; }
    .kpi .v { font-size: 16px; font-weight: 700; margin-top: 4px; color: #111827; }
    .curve-card { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
    .curve-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; color: #475569; }
    .box { background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 10px; padding: 12px 14px; font-size: 13px; margin: 14px 0; line-height: 1.6; }
    .foot { font-size: 11px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 10px; margin-top: 16px; }
    @media (max-width: 540px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>数理棋局 · 物理微积分实感实验记录单</h1>
    <div class="sub">实验时间：${escapeHtml(dateStr)} &nbsp;|&nbsp; 数据来源：${escapeHtml(sourceLabel)} &nbsp;|&nbsp; 采样点数：${payload.samples.length}</div>
    <div class="grid">
      <div class="kpi"><div class="k">峰值加速度 a_max</div><div class="v">${payload.peakA.toFixed(2)} m/s²</div></div>
      <div class="kpi"><div class="k">速度极值时刻 t*</div><div class="v">${payload.peakT.toFixed(2)} s</div></div>
      <div class="kpi"><div class="k">峰值速度 v_max</div><div class="v">${payload.peakV.toFixed(2)} m/s</div></div>
      <div class="kpi"><div class="k">定积分净位移 Δs</div><div class="v">${payload.totalDisp.toFixed(2)} m</div></div>
    </div>
    ${svgA}
    ${svgV}
    ${svgS}
    <div class="box">
      <div><strong>拟合位移多项式（已交由 SymPy 符号验算建模）：</strong><code>${escapeHtml(payload.polySummary)}</code></div>
      <div><strong>微积分对应观察：</strong>当加速度 a(t)=v'(t) 由正变负过零时，速度曲线 v(t) 抵达局部极大值；位移 Δs 等于速度曲线下方带符号的面积积分 ∫v(t)dt。</div>
      <div><strong>学生实验反思记录：</strong>${escapeHtml(payload.reflection || '已观察到加速段正斜率、峰值点水平切线与减速段负加速度对总位移的影响。')}</div>
    </div>
    <div class="foot">合规说明：本实验记录单由《数理棋局 · Axiom》物理实感实验模块离线整理生成，实验结论与作业评分须由任课教师核验，不作为成绩唯一依据。</div>
  </div>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `数理棋局_物理微积分实验记录单_${new Date().toISOString().slice(0, 10)}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export interface DisciplineLabSheetPayload {
  subject: string
  experimentTitle: string
  metrics: Array<{ label: string; value: string }>
  stepsLog: Array<{ step: string; status: 'pass' | 'warn' | 'fail'; detail: string }>
  formulaOrPrinciple: string
  errorAnalysis: string
  studentReflection?: string
}

/**
 * Exports a self-contained printable A4 HTML Lab Sheet for Chemistry Titration SOP,
 * Biology Optical Microscope & Plasmolysis SOP, and Architecture Truss Statics Lab (Req 4).
 */
export function downloadDisciplineLabSheetHtml(payload: DisciplineLabSheetPayload): string {
  const dateStr = new Date().toLocaleString('zh-CN')
  const kpiHtml = payload.metrics
    .map(
      (m) =>
        `<div class="kpi"><div class="k">${escapeHtml(m.label)}</div><div class="v">${escapeHtml(m.value)}</div></div>`,
    )
    .join('')

  const rowsHtml = payload.stepsLog
    .map((row, idx) => {
      const badgeColor =
        row.status === 'pass' ? '#059669' : row.status === 'warn' ? '#d97706' : '#dc2626'
      const badgeText = row.status === 'pass' ? '规范达标' : row.status === 'warn' ? '存在偏差' : '操作预警'
      return `<tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:700;">${idx + 1}. ${escapeHtml(row.step)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;color:${badgeColor};font-weight:700;white-space:nowrap;">${badgeText}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#334155;">${escapeHtml(row.detail)}</td>
      </tr>`
    })
    .join('')

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>数理棋局 · ${escapeHtml(payload.subject)}实验操作记录单</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 24px; }
    .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; }
    .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
    h1 { font-size: 20px; margin: 4px 0 2px; }
    .sub { font-size: 12px; color: #64748b; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 14px 0 18px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px; text-align: center; }
    .kpi .k { font-size: 11px; color: #64748b; }
    .kpi .v { font-size: 16px; font-weight: 800; margin-top: 4px; color: #0e7490; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin: 10px 0 16px; }
    th { text-align: left; padding: 8px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; }
    .box { background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 12px 14px; font-size: 13px; margin: 12px 0; line-height: 1.65; }
    .errbox { background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; margin: 12px 0; line-height: 1.6; color: #78350f; }
    .foot { font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; margin-top: 16px; }
    @media print { .no-print { display: none; } body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div style="font-size:11px;font-weight:700;color:#0891b2;">数理棋局 · ${escapeHtml(payload.subject)}规范实验操作记录单</div>
        <h1>${escapeHtml(payload.experimentTitle)}</h1>
        <div class="sub">实验日期：${escapeHtml(dateStr)}</div>
      </div>
      <button class="no-print" onclick="window.print()" style="padding:7px 14px;border-radius:8px;border:none;background:#0891b2;color:#fff;font-weight:700;cursor:pointer;">打印 / 存为 PDF</button>
    </div>
    <div class="grid">${kpiHtml}</div>
    <table>
      <thead>
        <tr>
          <th>关键操作步骤（SOP）</th>
          <th>规范状态</th>
          <th>观测现象与误差记录</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="box">
      <div><strong>核心实验原理与计算公式：</strong>${escapeHtml(payload.formulaOrPrinciple)}</div>
      ${payload.studentReflection ? `<div style="margin-top:6px;"><strong>实验反思：</strong>${escapeHtml(payload.studentReflection)}</div>` : ''}
    </div>
    <div class="errbox">
      <strong>系统误差与安全分析：</strong>${escapeHtml(payload.errorAnalysis)}
    </div>
    <div class="foot">合规说明：本记录单由《数理棋局 · 万象裂陆》实验实操模块生成，用于实验预习与复盘巩固，正式实验考核须由任课教师核验。</div>
  </div>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `数理棋局_${payload.subject}实验记录单_${stamp}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return a.download
}
