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
    tool: '智云杭州 AIStore · Qwen3.8-max 视觉与语言模型',
    scope: '脱敏纸质作业拆题、手写答案 OCR、自有板书提炼、3B1B 微课分镜草稿与剧情人格润色',
    guardrail: '拍照拆题强制学生 1 秒确认 + SymPy 验算；AI 讲评与微课均标注「须经师生核验」',
  },
  {
    tool: '可灵 4.5 / Kling Image 4.0（原创多媒体生成）',
    scope: '序章/结局 2 部无水印原创剧场版动画、7 张角色半身立绘与 3 张 9:16 电影场景空镜',
    guardrail: '100% 本团队原创提示词生成，不搬运任何外部商业游戏美术、动漫或出版教材版权内容',
  },
  {
    tool: '浏览器端 Canvas / DeviceMotion 本地引擎',
    scope: '上传前本地涂黑姓名学号、3 秒手机陀螺仪/加速度数值积分实验、八大学科确定性物理/流体/电路/结构力学小游戏与程序化 Web Audio 音效',
    guardrail: '服务器内存识图不落盘保存原图；传感器与八大学科小游戏纯本地确定性解算，零幻觉、零 PII 外泄',
  },
]

const OPEN_SOURCE_LIST = [
  { name: 'React 19 & Vite 6 & Capacitor 7', license: 'MIT', role: '移动端优先 Web 与 Android APK 封装' },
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
                <strong className="ui-text-primary">• 已完整实装（数学主线全链路）：</strong>
                《万象裂陆》中央邦国「阿克西姆城邦」一元微积分 7 大题型（一阶/高阶求导、极值、拐点、定积分、不定积分、极限）SymPy 独立验算、3D 棋盘对弈、7 章原创微教材与 3B1B 图解、可溯源课程问答、拍照脱敏拆题、教师教学工作台（含免密评审示范舱）及双无水印剧场版电影与全屏 Galgame 叙事。
              </li>
              <li>
                <strong className="ui-text-primary">• 八大学科高精 Canvas 视觉交互小游戏（全员已可游玩）：</strong>
                物理「熵火高地」（斜抛能量弹射 + 3 秒真机加速度传感双模）、化学「元素公国」（烧瓶酸碱滴定终点 + 分子守恒）、Python「矩阵特区」（赛博总线数据包分流 + 循环熔断）、英语「巴别列岛」（双灯塔词根破译 + 长难句架桥）、历史「时序书院」（古卷透光鉴伪 + 青铜纪年齿轮）、生物「伊甸林地」（荧光 DNA 双螺旋 + 生态稳态）、地理「万象山脉」（等高线实时海拔剖面 + 寒暖洋流）、建筑学「方舟桥城」（三角形桁架搭建 + 实时拉压内力通车测试）。
              </li>
              <li>
                <strong className="ui-text-primary">• 首次修习选科、迷雾地图与「其他学科」未知远境拓荒：</strong>
                首次进入可自由勾选修习学科（未选学科在裂陆地图呈局域迷雾态，支持一键驱散或在「档案」随时调整）；勾选「其他学科」将自动在裂陆外缘生成专属未知远境拓荒锚点。
              </li>
            </ul>
          </div>

          {/* Transparent AI Tools & Anti-Hallucination Division Table */}
          <div className="rounded-[13px] ui-elevated p-3.5 space-y-2.5">
            <div className="font-bold ui-text-primary flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              AI 模型分工、原创内容与防幻觉边界披露（赛题一合规核查）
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
                    ✓ 核验与合规边界：{row.guardrail}
                  </div>
                </div>
              ))}
            </div>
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
