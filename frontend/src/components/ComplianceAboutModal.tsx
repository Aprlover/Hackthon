import { CheckCircle2, Code2, Compass, ShieldCheck, X } from 'lucide-react'
import { createPortal } from 'react-dom'

interface Props {
  onClose: () => void
}

const OPEN_SOURCE_LIST = [
  { name: 'React 19 & Vite 6', license: 'MIT', role: '移动端优先前端框架与构建' },
  { name: 'Three.js / @react-three/fiber', license: 'MIT', role: '3D 阿克西姆棋盘与十二动画演出' },
  { name: 'KaTeX & Tailwind CSS', license: 'MIT', role: '教科书级公式排版与浅深双主题' },
  { name: 'FastAPI & Pydantic', license: 'MIT', role: '异步后端 API 与强契约校验' },
  { name: 'SymPy', license: 'BSD-3-Clause', role: '独立符号计算与零幻觉判题核心' },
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
              功能实装范围与概念验证边界（如实说明）
            </div>
            <ul className="space-y-1.5 ui-text-secondary leading-relaxed">
              <li>
                <strong className="ui-text-primary">• 已完整实装：</strong>
                数学「阿克西姆文明」一元微积分 7 大题型（一阶/高阶求导、极值、拐点、定积分、不定积分、极限）SymPy 独立验算、3D 棋盘对弈、7 章原创微教材与 3B1B 图解、可溯源课程问答、拍照拆题与教师工作台全链路。
              </li>
              <li>
                <strong className="ui-text-primary">• 实感实验原型：</strong>
                物理「熵之星域」3 秒加速度传感微积分实验（支持手机加速度计与仿真波形导出实验记录单）。
              </li>
              <li>
                <strong className="ui-text-primary">• 多学科拓展路线图：</strong>
                Python、化学、英语、历史、生物、地理、建筑学等 7 个世界为多学科统一世界观架构规划，后续按同一套题库与剧情剧本协议逐步接入。
              </li>
            </ul>
          </div>

          {/* Track-1 3 Compliance Redlines */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--semantic-ok)' }} />
              教育 AI 合规与隐私承诺
            </div>
            <ul className="space-y-1.5 ui-text-secondary leading-relaxed">
              <li>
                <strong className="ui-text-primary">1. 师生核验机制：</strong>
                数学答案由 SymPy 独立验算；AI 错因推测、备课建议、讲义提炼与微课分镜均标注「须经师生核验」，绝不直接作为成绩或处分唯一依据。
              </li>
              <li>
                <strong className="ui-text-primary">2. 版权合规：</strong>
                7 章微教材、3B1B 矢量图解与角色立绘均为本团队原创生成；拍笔记/板书要求用户确认来源为自有或公开教学材料。
              </li>
              <li>
                <strong className="ui-text-primary">3. 隐私脱敏不留图：</strong>
                拍照上传前提供画笔涂黑遮挡姓名学号；服务器仅在内存中识图、不落盘保存学生作业原图；教师学情看板仅展示匿名聚合统计，且前端源码绝不保存教师密钥。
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
