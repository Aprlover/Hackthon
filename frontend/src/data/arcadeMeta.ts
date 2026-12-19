import type { MiniGameWorldId } from '../utils/v5LearningStore'

export const ARCADE_META: Record<
  MiniGameWorldId,
  { subject: string; nation: string; gameTitle: string; subtitle: string; accent: string; monogram: string }
> = {
  entropy: {
    subject: '物理',
    nation: '熵火高地',
    gameTitle: '熵火抛体与盲算实验',
    subtitle: '斜抛机械能守恒 · 无虚线盲算挑战 · 3s真机传感',
    accent: '#ea580c',
    monogram: 'ΔE',
  },
  elementia: {
    subject: '化学',
    nation: '元素公国',
    gameTitle: '酸碱滴定规范 SOP 实验室',
    subtitle: '检漏润洗排气泡 · 弯月面视差读数 · 误差与配平',
    accent: '#9333ea',
    monogram: 'H₂O',
  },
  cybermatrix: {
    subject: 'Python',
    nation: '矩阵特区',
    gameTitle: '赛博总线 · 多用例追踪',
    subtitle: '变量追踪表 · is None 空值分流 · while 熔断断言',
    accent: '#0891b2',
    monogram: '</>',
  },
  babel: {
    subject: '英语',
    nation: '巴别列岛',
    gameTitle: '迷雾灯塔 · 句法架桥',
    subtitle: '高频词根独立破译 · 无标签长难句句法架桥',
    accent: '#0284c7',
    monogram: 'Aa',
  },
  chronos: {
    subject: '历史',
    nation: '时序书院',
    gameTitle: '检档透光镜 · 纪年齿轮',
    subtitle: '中性线索史料鉴伪 · 世界科技纪年齿轮啮合',
    accent: '#d97706',
    monogram: '⏳',
  },
  eden: {
    subject: '生物',
    nation: '伊甸林地',
    gameTitle: '光学显微镜 SOP · 质壁分离',
    subtitle: '对光倒像高倍细准焦 · 质壁分离复原 · 双螺旋',
    accent: '#059669',
    monogram: '🔬',
  },
  terra: {
    subject: '地理',
    nation: '万象山脉',
    gameTitle: '等高线高程雷达',
    subtitle: '纯高程等高线判读选线 · 寒暖洋流气候校准',
    accent: '#0d9488',
    monogram: 'N↑',
  },
  ark: {
    subject: '建筑学',
    nation: '方舟桥城',
    gameTitle: '方舟桁架静力平衡实验室',
    subtitle: '2D刚度矩阵轴力求解 · 挠度与安全系数校核',
    accent: '#e11d48',
    monogram: '△',
  },
}
