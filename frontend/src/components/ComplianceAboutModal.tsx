import { CheckCircle2, Code2, Compass, Cpu, ShieldCheck, X } from 'lucide-react'
import { AnimatedModal } from './AnimatedModal'

interface Props {
  onClose: () => void
}

const AI_TOOL_DISCLOSURE = [
  {
    tool: 'SymPy 符号计算引擎（参考解与等价校验）',
    scope: '一元微积分 7 大题型等价验算、确定性错因诊断与变化塔切线真值校验',
    guardrail: '符号计算与大模型分开运行。识别、定义域与数值精度均可能影响结果，疑难题请师生核验。',
  },
  {
    tool: '后端 AI 服务 & 可选用户自带 OpenAI 兼容 Key（BYO AI）',
    scope: '脱敏纸质作业拆题、课件大白话精讲增强、万象游戏工坊自由 HTML5 原型生成与迭代微调',
    guardrail:
      '联网增强会将所选内容发送至服务端或指定模型。自填密钥保存在本机，请勿在共用设备上保存。AI 输出需师生核验。',
  },
  {
    tool: 'HTML5 游戏安全沙箱隔离（<iframe sandbox="allow-scripts">）',
    scope: '运行万象游戏工坊引擎 B 生成的单文件 HTML5 互动学习小游戏，并通过 postMessage 上报试玩成绩',
    guardrail: '严格禁用 allow-same-origin 与弹窗跳转权限，隔离 DOM / Cookie / 本地存储，防止脚本越权访问',
  },
  {
    tool: '浏览器端本地解析与物理/实验仿真引擎',
    scope: 'PPTX / PDF / DOCX 浏览器本地按需解析（内置离线 PDF Worker，零外部 CDN）、Web Speech 语音播客、Web Notifications & .ics 日历提醒、化学滴定 SOP / 生物显微镜 SOP / 建筑 2D 刚度矩阵桁架解算与 8 大学科视觉小游戏',
    guardrail: '课件在本机提取文本。联网拍题会提交处理后的图像，请先遮挡个人信息。实验使用简化模型，仅供学习。',
  },
]

const OPEN_SOURCE_LIST = [
  { name: 'React 19 & Vite 6 & Capacitor 7', license: 'MIT', role: '网页与 Android 应用封装' },
  { name: 'Three.js / @react-three/fiber', license: 'MIT', role: '3D 阿克西姆棋盘与十二动画演出' },
  { name: 'KaTeX & Tailwind CSS', license: 'MIT', role: '教科书级公式排版与浅深双主题' },
  { name: 'JSZip', license: 'MIT / GPLv3 (MIT 选用)', role: '浏览器端本地解析 .pptx / .docx 课件文本结构' },
  { name: 'pdfjs-dist (PDF.js)', license: 'Apache-2.0', role: '本地打包 Worker 离线解析 .pdf 课件文本，零外链 CDN' },
  { name: 'FastAPI & Pydantic & SymPy', license: 'MIT / BSD-3-Clause', role: '后端校验与符号计算' },
  { name: 'Anime.js v5', license: 'MIT', role: '详情弹窗物理弹簧、星盘线绘与交互微动效' },
  { name: 'Lucide Icons & qrcode', license: 'ISC / MIT', role: '线性图标系统与离线 SVG 二维码' },
]

export function ComplianceAboutModal({ onClose }: Props) {
  return (
    <AnimatedModal
      onClose={onClose}
      zIndexClass="z-[95]"
      staggerMs={38}
      panelClassName="w-full md:max-w-xl max-h-[calc(var(--vh,1vh)*88)] ui-surface rounded-t-[24px] md:rounded-[24px] border border-[var(--border-strong)] flex flex-col overflow-hidden shadow-2xl safe-bottom"
    >
      {(requestClose) => (
        <>
        <div className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--semantic-ok)' }} />
            <h2 className="text-sm md:text-base font-bold font-display ui-text-primary">合规边界、原型说明与开源许可</h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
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
                <strong className="ui-text-primary">• 课堂与版本范围：</strong>
                高数支持拍题与计算验证，其他学科提供练习、归档或互动原型。真实班级依赖联网，收件箱在前台同步，演示班使用合成数据。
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
                上传前请涂黑姓名学号，只使用自有或获授权材料。「重置本地演示缓存」不删除服务器上的作业、批注与已发布帖子。
              </li>
            </ul>
          </div>

          <section className="rounded-xl p-3 ui-elevated text-xs leading-relaxed space-y-2">
            <strong>创作与人工核验</strong>
            <p>团队负责选题、人物设定、教学交互、版本取舍及验收。Antigravity 和 Codex 辅助设计、编码与测试，可灵 AI 辅助制作终结演出。外部课程链接的权利归原作者。</p>
            <p>学情统计按匿名会话汇总，仅用于练习反馈。AI 讲评建议须教师复核，不作为成绩或处分的唯一依据。</p>
          </section>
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
        </>
      )}
    </AnimatedModal>
  )
}
