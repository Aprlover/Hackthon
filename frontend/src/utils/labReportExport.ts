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
