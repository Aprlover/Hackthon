import { CheckCircle2, Code2, Compass, Cpu, ShieldCheck, X } from 'lucide-react'
import { createPortal } from 'react-dom'

interface Props {
  onClose: () => void
}

const AI_TOOL_DISCLOSURE = [
  {
    tool: 'SymPy 符号计算引擎（零幻觉真值核心）',
    scope: '一元微积分 7 大题型等价验算、确定性错因诊断与变化塔切线真值校验',
    guardrail: '纯数学符号演算，与大语言模型严格解耦，杜绝大模型算错数',
  },
  {
    tool: '后端 AI 服务 & 可选用户自带 OpenAI 兼容 Key（BYO AI）',
    scope: '脱敏纸质作业拆题、课件大白话精讲增强、万象游戏工坊自由 HTML5 原型生成与迭代微调',
    guardrail:
      '源码绝不硬编码任何密钥或私网 IP；用户可选填写的 BYO Key 仅保存在本机浏览器存储，AI 生成内容均标注「须经师生核验」，未配置时自动无缝切换至本地确定性离线引擎',
  },
  {
    tool: 'HTML5 游戏安全沙箱隔离（<iframe sandbox="allow-scripts">）',
    scope: '运行万象游戏工坊引擎 B 生成的单文件 HTML5 互动学习小游戏，并通过 postMessage 上报试玩成绩',
    guardrail: '严格禁用 allow-same-origin 与弹窗跳转权限，隔离 DOM / Cookie / 本地存储，防止脚本越权访问',
  },
  {
    tool: '浏览器端本地解析与物理/实验仿真引擎',
    scope: 'PPTX / PDF / DOCX 浏览器本地按需解析（内置离线 PDF Worker，零外部 CDN）、Web Speech 语音播客、Web Notifications & .ics 日历提醒、化学滴定 SOP / 生物显微镜 SOP / 建筑 2D 刚度矩阵桁架解算与 8 大学科视觉小游戏',
    guardrail: '课件与作业原件均在本地解析处理、不落盘留存隐私文件；实验力学与化学滴定均由确定性数学/物理方程解算，零幻觉',
  },
]

const OPEN_SOURCE_LIST = [
  { name: 'React 19 & Vite 6 & Capacitor 7', license: 'MIT', role: 'Web 端优先架构与未来 Android APK 封装适配' },
  { name: 'Three.js / @react-three/fiber', license: 'MIT', role: '3D 阿克西姆棋盘与十二动画演出' },
  { name: 'KaTeX & Tailwind CSS', license: 'MIT', role: '教科书级公式排版与浅深双主题' },
  { name: 'JSZip', license: 'MIT / GPLv3 (MIT 选用)', role: '浏览器端本地解析 .pptx / .docx 课件文本结构' },
  { name: 'pdfjs-dist (PDF.js)', license: 'Apache-2.0', role: '本地打包 Worker 离线解析 .pdf 课件文本，零外链 CDN' },
  { name: 'FastAPI & Pydantic & SymPy', license: 'MIT / BSD-3-Clause', role: '后端契约校验与零幻觉符号计算核心' },
  { name: 'Lucide Icons & qrcode', license: 'ISC / MIT', role: '线性图标系统与离线 SVG 二维码' },
]

export function ComplianceAboutModal({ onClose }: Props) {
  const node = (
    <div
      data-no-rubber="true"
      className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[88dvh] ui-surface rounded-t-2xl md:rounded-2xl flex flex-col overflow-hidden shadow-2xl safe-bottom"
      >
        <div className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--semantic-ok)' }} />
            <h2 className="text-sm md:text-base font-bold ui-text-primary">合规边界、原型说明与开源许可</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[9px] ui-elevated flex items-center justify-center ui-text-secondary hover:ui-text-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4 text-xs">
          {/* Implementation Scope Honesty */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              功能实装范围与技术边界（如实说明）
            </div>
            <ul className="space-y-1.5 ui-text-secondary leading-relaxed">
              <li>
                <strong className="ui-text-primary">• 万象游戏工坊（双引擎）：</strong>
                支持一句话输入主题（或一键导入课件总结/错题本）→ 1 轮澄清问答 → 引擎 A 确定性知识规则 Canvas 与引擎 B 沙箱 HTML5 试玩及自然语言迭代 → 导出 AXIOM-GAME 口令或发布茶馆。
              </li>
              <li>
                <strong className="ui-text-primary">• 学科规范实验实操与无剧透小游戏：</strong>
                化学 8 步酸碱滴定 SOP（检漏/润洗误差分析/弯月面视差/公式验算）、生物光学显微镜规范操作与质壁分离实验、建筑学 2D 直接刚度矩阵桁架拉压求解、物理无虚线盲算与 3s 传感积分，以及 Python/英语/历史/地理去剧透实证小游戏。
              </li>
              <li>
                <strong className="ui-text-primary">• 备考、通知、课件与茶馆生态：</strong>
                多学科考试目标与三阶段冲刺引擎、秩序勋章墙（22 枚分级成就与可佩戴称号）、站内/浏览器通知与 .ics 日历闹钟导出、PPTX/PDF/DOCX 大白话精讲与全网高分讲解直达，以及按「点赞+收藏」降序排行的全科弈理茶馆。
              </li>
              <li>
                <strong className="ui-text-primary">• 暂缓打包 APK（Web 全功能优先）：</strong>
                当前阶段聚焦 Web 端体验打磨，已暂停 CI 自动打包 APK（保留手动 workflow_dispatch 触发），待全功能联调完毕后统一封装安装包。
              </li>
            </ul>
          </div>

          {/* Transparent AI Tools & Anti-Hallucination Division Table */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2.5">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              AI 模型分工、沙箱隔离与防幻觉边界披露
            </div>
            <div className="space-y-2">
              {AI_TOOL_DISCLOSURE.map((row) => (
                <div
                  key={row.tool}
                  className="rounded-[10px] p-2.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1"
                >
                  <div className="font-bold ui-text-primary text-[11.5px]">{row.tool}</div>
                  <div className="text-[11px] ui-text-secondary leading-snug">
                    <span className="font-semibold ui-text-primary">用途：</span>
                    {row.scope}
                  </div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--semantic-ok)' }}>
                    ✓ 核验与安全边界：{row.guardrail}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compliance Redlines */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} />
              教育 AI 合规与隐私承诺
            </div>
            <ul className="space-y-1.5 ui-text-secondary leading-relaxed">
              <li>
                <strong className="ui-text-primary">1. 师生核验机制：</strong>
                数学答案由 SymPy 独立验算；实验误差、课件大白话总结与 AI 建议均标注辅助参考，绝不直接作为课程成绩唯一依据。
              </li>
              <li>
                <strong className="ui-text-primary">2. 隐私脱敏与一键清理：</strong>
                上传前支持画笔涂黑遮挡姓名学号；课件文本、本地短视频与自定义 AI 配置均保存在用户本机，可在「档案 → 重置本地演示缓存」一键彻底清除（含 IndexedDB）。
              </li>
            </ul>
          </div>

          {/* Open-Source Licenses */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              主要开源组件与许可清单
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {OPEN_SOURCE_LIST.map((lib) => (
                <div key={lib.name} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold ui-text-primary">{lib.name}</div>
                    <div className="text-[11px] ui-text-muted">{lib.role}</div>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded-[6px] text-[10px] font-mono font-semibold shrink-0"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {lib.license}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}
