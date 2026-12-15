import type {
  ExtractNotesResponse,
  MicroLectureItem,
  ProblemType,
  TeacherAnalytics,
  TeacherTaskCode,
  TextbookCard,
  VerifyQueueItem,
} from '../types'

const KEY_TASKS = 'axiom_v4_tasks'
const KEY_VERIFY = 'axiom_v4_verify_queue'
const KEY_LECTURES = 'axiom_v4_micro_lectures'

/**
 * 100% Original Micro-Textbook Cards (zero pirated textbook scans).
 * Designed as concise, high-clarity study cards paired with SymPy verification.
 */
export const ORIGINAL_TEXTBOOK_CARDS: TextbookCard[] = [
  {
    id: 'tb-derivative',
    topic: 'derivative',
    chapterNo: '01',
    title: '复合函数求导与链式法则',
    subtitle: '外层求导保留内层，再乘内层导数',
    theoremName: '链式法则 (Chain Rule)',
    formulaLatex: "\\frac{d}{dx} f\\big(g(x)\\big) = f'\\big(g(x)\\big) \\cdot g'(x)",
    intuition: '把复合函数想象成齿轮啮合：外齿轮转动的瞬时速度，等于外层对内层的传动比乘以内层自身的转速。',
    diagramCaption: '图示：随着 x 增大，内层 x² 变化越来越快，正弦波形被横向压缩，切线斜率必须乘上内层伸缩因子 2x。',
    steps: [
      '从最外层函数向内剥洋葱，明确外层 f(u) 与内层 u = g(x)。',
      '先对外层求导并保持内层表达 u 原封不动。',
      '逐层向内乘以 g\'(x)，乘积项与根式幂次同步化简。',
    ],
    workedExample: {
      questionText: '经典例题：求函数 y = x² e^(sin x) 的导数',
      questionLatex: 'y = x^2 e^{\\sin x}',
      steps: [
        { label: '第 1 步 · 先用乘积法则拆成两项', latex: "y' = (x^2)'e^{\\sin x} + x^2\\big(e^{\\sin x}\\big)'" },
        { label: '第 2 步 · 对指数复合项用链式法则', latex: "\\big(e^{\\sin x}\\big)' = e^{\\sin x} \\cdot (\\sin x)' = e^{\\sin x}\\cos x" },
        {
          label: '第 3 步 · 合并公因式化简',
          latex: "\\begin{aligned} y' &= 2xe^{\\sin x} + x^2\\cos x\\,e^{\\sin x} \\\\ &= x(2 + x\\cos x)e^{\\sin x} \\end{aligned}",
        },
      ],
      answerLatex: "y' = x(2 + x\\cos x)e^{\\sin x}",
    },
    redTrapTitle: '高频红印陷阱：漏乘内层导数',
    redTrapLatex: "\\big(\\sin(x^2)\\big)' \\neq \\cos(x^2)",
    blackFixTitle: 'SymPy 验算正解：补全内层 2x',
    blackFixLatex: "\\big(\\sin(x^2)\\big)' = \\cos(x^2)\\cdot (x^2)' = 2x\\cos(x^2)",
    goalText: '链式法则与切线斜率专项巩固',
  },
  {
    id: 'tb-extrema',
    topic: 'extrema',
    chapterNo: '02',
    title: '单调区间与极值点判别',
    subtitle: '一阶导找驻点，变号/二阶导验真伪',
    theoremName: '费马引理与极值充分条件',
    formulaLatex: "f'(x_0) = 0 \\;\\land\\; \\begin{cases} f''(x_0) > 0 & \\Rightarrow \\text{极小值} \\\\ f''(x_0) < 0 & \\Rightarrow \\text{极大值} \\end{cases}",
    intuition: '山峰顶点与山谷底部的切线都是水平的；但有些水平台阶（如 x³ 在 0 处）只是短暂停顿，并未掉头。',
    diagramCaption: '图示对比：左图驻点左右一阶导变号形成真峰谷；右图 x³ 在 0 处切线虽水平但左右皆增，属于伪驻点。',
    steps: [
      '求出导函数 f\'(x)，解方程 f\'(x) = 0 得到全部驻点（同时留意不可导点）。',
      '用驻点切分数轴区间，检验 f\'(x) 在驻点左右两侧是否真正变号。',
      '也可用二阶导数快速判别；若 f\'\'(x₀)=0，必须退回左右一阶导符号检验。',
    ],
    workedExample: {
      questionText: '经典例题：求 f(x) = x³ - 3x² - 9x + 5 的极值点',
      questionLatex: 'f(x) = x^3 - 3x^2 - 9x + 5',
      steps: [
        { label: '第 1 步 · 求一阶导并因式分解', latex: "f'(x) = 3x^2 - 6x - 9 = 3(x + 1)(x - 3) = 0" },
        { label: '第 2 步 · 解得两个驻点', latex: 'x_1 = -1,\\quad x_2 = 3' },
        { label: '第 3 步 · 用二阶导 f\'\'(x)=6x-6 判别', latex: "f''(-1) = -12 < 0\\;(\\text{极大}),\\quad f''(3) = 12 > 0\\;(\\text{极小})" },
      ],
      answerLatex: 'x = -1\\;(\\text{极大值 } 10),\\quad x = 3\\;(\\text{极小值 } -22)',
    },
    redTrapTitle: '高频红印陷阱：驻点直接当极值点',
    redTrapLatex: "f(x)=x^3 \\Rightarrow f'(0)=0,\\; \\text{但 } x=0 \\text{ 不是极值点}",
    blackFixTitle: 'SymPy 验算正解：检验左右符号变化',
    blackFixLatex: "f'(x)=3x^2 \\ge 0 \\;\\text{恒不变号} \\Rightarrow \\text{无极值点 (none)}",
    goalText: '单调区间与真假极值判别专项',
  },
  {
    id: 'tb-inflection',
    topic: 'inflection',
    chapterNo: '03',
    title: '曲线凹凸性与拐点突变',
    subtitle: '二阶导符号决定弯曲方向，穿零变号才是拐点',
    theoremName: '二阶导凹凸判别定理',
    formulaLatex: "f''(x) > 0 \\;(\\text{下凸/凹向上}),\\quad f''(x) < 0 \\;(\\text{上凸/凹向下})",
    intuition: '开车沿曲线行驶：方向盘左打是下凸、右打是上凸，方向盘从左打切换到右打的那一瞬间就是拐点。',
    diagramCaption: '图示：在拐点 x = 1 处，曲线弯曲方向由橙色上凸切换为蓝紫下凸，切线直接从曲线一侧穿透到另一侧。',
    steps: [
      '连续求两次导得到二阶导数 f\'\'(x)。',
      '解方程 f\'\'(x) = 0 找到候选点。',
      '验证候选点左右两侧 f\'\'(x) 是否异号：变号才是真拐点，不变号则剔除。',
    ],
    workedExample: {
      questionText: '经典例题：求 f(x) = x³ - 3x² - 9x + 5 的凹凸区间与拐点',
      questionLatex: 'f(x) = x^3 - 3x^2 - 9x + 5',
      steps: [
        { label: '第 1 步 · 连续求一阶、二阶导数', latex: "f'(x) = 3x^2 - 6x - 9,\\quad f''(x) = 6x - 6 = 6(x - 1)" },
        { label: '第 2 步 · 令二阶导为 0 找候选点', latex: "6(x - 1) = 0 \\;\\Longrightarrow\\; x = 1" },
        { label: '第 3 步 · 检验 x = 1 左右符号变化', latex: "x < 1: f''(x) < 0\\;(\\text{上凸});\\quad x > 1: f''(x) > 0\\;(\\text{下凸})" },
      ],
      answerLatex: '\\text{唯一拐点 } x = 1,\\; (1,\\,-6)',
    },
    redTrapTitle: '高频红印陷阱：忽略偶次重根不变号',
    redTrapLatex: "f(x)=x^4 \\Rightarrow f''(0)=0,\\; \\text{但 } f''(x)=12x^2 \\ge 0 \\text{ 非拐点}",
    blackFixTitle: 'SymPy 验算正解：确认二阶导变号',
    blackFixLatex: "f(x)=x^3-3x^2 \\Rightarrow f''(x)=6(x-1) \\;\\text{在 } x=1 \\text{ 异号}",
    goalText: '曲线凹凸性与真假拐点专项',
  },
  {
    id: 'tb-integral',
    topic: 'definite_integral',
    chapterNo: '04',
    title: '定积分、分部积分与有向面积',
    subtitle: '微分的逆累积：从加速度到速度与位移',
    theoremName: '牛顿-莱布尼茨公式 (FTC)',
    formulaLatex: "\\int_a^b f(x)\\,dx = F(b) - F(a), \\quad \\int u\\,dv = uv - \\int v\\,du",
    intuition: '定积分就是把无数个极窄的矩形贡献累加起来：曲线在 x 轴下方贡献负面积，正如减速阶段拉低总速度。',
    diagramCaption: '图示：区间 [0, π] 内曲线位于 x 轴上方贡献正面积 +π，若越过 π 落入下方则产生负面积相互抵消。',
    steps: [
      '先观察被积函数是否对称（奇函数在 [-a, a] 积分为 0）或可直接凑微分。',
      '多项式乘三角/指数函数优先使用分部积分（按“反对幂指三”选 u）。',
      '代入上下限做 F(b) - F(a)，仔细检查负号与三角端点值。',
    ],
    workedExample: {
      questionText: '经典例题：计算定积分 ∫₀^π x sin x dx',
      questionLatex: '\\int_0^{\\pi} x\\sin x\\,dx',
      steps: [
        { label: '第 1 步 · 设 u = x，dv = sin x dx', latex: 'u = x \\Rightarrow du = dx;\\quad dv = \\sin x\\,dx \\Rightarrow v = -\\cos x' },
        { label: '第 2 步 · 套用分部积分公式', latex: '= \\big[-x\\cos x\\big]_0^{\\pi} + \\int_0^{\\pi} \\cos x\\,dx = \\big[-x\\cos x + \\sin x\\big]_0^{\\pi}' },
        { label: '第 3 步 · 代入上下限并化简符号', latex: '= \\big(-\\pi(-1) + 0\\big) - \\big(0 + 0\\big) = \\pi' },
      ],
      answerLatex: '\\int_0^{\\pi} x\\sin x\\,dx = \\pi',
    },
    redTrapTitle: '高频红印陷阱：上下限减法或负面积漏号',
    redTrapLatex: "\\int_0^{\\pi} x\\sin x\\,dx \\neq -\\pi \\;(\\text{代上限漏负号})",
    blackFixTitle: 'SymPy 验算正解：分部积分逐项展开',
    blackFixLatex: "\\big[-x\\cos x + \\sin x\\big]_0^{\\pi} = (-\\pi(-1)+0) - 0 = \\pi",
    goalText: '定积分与分部积分计算专项',
  },
]

export const DEFAULT_MICRO_LECTURES: MicroLectureItem[] = [
  {
    videoId: 'mv-chain-01',
    title: '45 秒攻克复合函数链式法则',
    topic: 'derivative',
    sourceType: 'ai_storyboard',
    teacherVerified: true,
    notice: '已由教研示范核验 · 动态板书微课支持语音与倍速',
    updatedAt: '2026-12-14',
    scenes: [
      {
        durationSec: 6,
        heading: '第 1 步 · 像剥洋葱一样拆层',
        latex: 'y = \\sin(x^2) \\;\\Longrightarrow\\; y = \\sin(u),\\; u = x^2',
        narration: '遇到复合函数先别慌，第一步把最外层的正弦函数和内层的 x 平方清晰拆开。',
        callout: '先定位外层 f(u) 与内层 g(x)',
      },
      {
        durationSec: 7,
        heading: '第 2 步 · 外层求导，内层原样不动',
        latex: "\\frac{dy}{du} = \\cos(u) = \\cos(x^2)",
        narration: '对外层正弦求导得到余弦，记住括号里的 x 平方这一步绝对不要改动。',
        callout: '常见误区：不要在这里直接写成 cos(2x)',
      },
      {
        durationSec: 7,
        heading: '第 3 步 · 补乘内层导数，完成闭环',
        latex: "y' = \\cos(x^2) \\cdot (x^2)' = 2x\\cos(x^2)",
        narration: '最后乘上内层 x 平方的导数 2x，得到最终经过 SymPy 验算的标准答案 2x 乘 cos x 平方。',
        callout: '链式法则口诀：外导内不变，再乘内层导',
      },
    ],
  },
  {
    videoId: 'mv-extrema-02',
    title: '40 秒识破伪极值点陷阱',
    topic: 'extrema',
    sourceType: 'ai_storyboard',
    teacherVerified: true,
    notice: '已由教研示范核验 · 动态板书微课支持语音与倍速',
    updatedAt: '2026-12-14',
    scenes: [
      {
        durationSec: 6,
        heading: '第 1 步 · 求一阶导并解驻点',
        latex: "f(x) = x^3 - 3x^2 + 2 \\;\\Longrightarrow\\; f'(x) = 3x(x - 2) = 0",
        narration: '求极值第一步先算一阶导数并因式分解，很快就能解出两个驻点 x 等于 0 和 x 等于 2。',
        callout: '驻点只是候选，不等于一定是极值点',
      },
      {
        durationSec: 7,
        heading: '第 2 步 · 用二阶导快速验真伪',
        latex: "f''(x) = 6x - 6 \\;\\Longrightarrow\\; f''(0) = -6 < 0,\\; f''(2) = 6 > 0",
        narration: '代入二阶导数检验：在 0 处二阶导为负，是极大值点；在 2 处二阶导为正，是极小值点。',
        callout: '口诀：二阶导负为峰（极大），正为谷（极小）',
      },
      {
        durationSec: 6,
        heading: '第 3 步 · 警惕 f\'\'=0 的伪驻点',
        latex: "g(x)=x^3:\\; g'(0)=0,\\; g''(0)=0 \\;\\text{且 } g'(x)=3x^2\\ge 0 \\text{ 不变号}",
        narration: '如果遇到像 x 三次方这样二阶导也为 0 的情况，一定要看一阶导左右符号，不变号就不是极值点。',
        callout: '必考陷阱：x³ 在 0 处无极值',
      },
    ],
  },
  {
    videoId: 'mv-integral-03',
    title: '45 秒掌握分部积分与物理位移',
    topic: 'definite_integral',
    sourceType: 'ai_storyboard',
    teacherVerified: false,
    notice: 'AI 辅助生成的板书微课脚本，须经教师核验后正式发布。',
    updatedAt: '2026-12-14',
    scenes: [
      {
        durationSec: 6,
        heading: '第 1 步 · 选好 u 与 dv',
        latex: "\\int_0^{\\pi} x\\sin x\\,dx: \\quad u = x,\\; dv = \\sin x\\,dx",
        narration: '多项式乘三角函数优先用分部积分，把求导后会变简单的 x 设为 u，把 sin x dx 凑进 dv。',
        callout: '幂函数放 u，三角/指数放 dv',
      },
      {
        durationSec: 7,
        heading: '第 2 步 · 套用公式并化简剩余积分',
        latex: "= \\big[-x\\cos x\\big]_0^{\\pi} + \\int_0^{\\pi} \\cos x\\,dx = \\big[-x\\cos x + \\sin x\\big]_0^{\\pi}",
        narration: '注意 sin x 的原函数带一个负号，因此减掉负的积分会变成加号，千万别算错符号。',
        callout: '负负得正，保留上下限括号',
      },
      {
        durationSec: 6,
        heading: '第 3 步 · 代入上下限 F(π) - F(0)',
        latex: "= \\big(-\\pi(-1) + 0\\big) - \\big(0 + 0\\big) = \\pi",
        narration: 'cos π 等于负一，负 π 乘负一得正 π，下限代入为 0，最终定积分精确结果等于 π。',
        callout: 'SymPy 验算精确值：pi',
      },
    ],
  },
  {
    videoId: 'mv-inflection-04',
    title: '35 秒看懂二阶导与拐点变号',
    topic: 'inflection',
    sourceType: 'ai_storyboard',
    teacherVerified: true,
    notice: '已由教研示范核验 · 动态板书微课支持语音与倍速',
    updatedAt: '2026-12-14',
    scenes: [
      {
        durationSec: 6,
        heading: '第 1 步 · 连求两阶导数',
        latex: "f(x)=x^3-3x^2-9x+5 \\;\\Longrightarrow\\; f''(x)=6x-6",
        narration: '找拐点先连求两次导数，得到二阶导数 6x 减 6，令它等于 0 求出候选点 x 等于 1。',
        callout: '拐点候选来自 f\'\'(x)=0 或不存在点',
      },
      {
        durationSec: 6,
        heading: '第 2 步 · 检验左右凹凸切换',
        latex: "x < 1: f''(x) < 0 \\;(\\text{上凸}) \\quad\\Big|\\quad x > 1: f''(x) > 0 \\;(\\text{下凸})",
        narration: '在 x 等于 1 的左侧二阶导小于 0，右侧大于 0，弯曲方向发生了真实切换，所以 x 等于 1 是拐点。',
        callout: '必须确认二阶导左右异号',
      },
    ],
  },
]

export const DEFAULT_TEACHER_TASKS: TeacherTaskCode[] = [
  {
    taskCode: 'AXIOM-204',
    title: '高数第 3 周 · 链式法则与极值随堂小测',
    problemTypes: ['derivative', 'extrema'],
    count: 3,
    mode: 'challenge',
    teacherNote: '重点检查复合函数内层导数与驻点二阶导判别。',
    createdAt: '2026-12-14 14:00',
  },
  {
    taskCode: 'CALC-309',
    title: '宿舍晚自习 · 定积分与拐点互助挑战',
    problemTypes: ['inflection', 'definite_integral'],
    count: 3,
    mode: 'practice',
    teacherNote: '先用第一步思路拆题，纸上推导完毕再输入答案。',
    createdAt: '2026-12-14 19:20',
  },
]

export const DEFAULT_VERIFY_QUEUE: VerifyQueueItem[] = [
  {
    entryId: 'demo-vq-1',
    stem: '求函数 y = sin(x^2) 的导数 y\'。',
    problemType: 'derivative',
    standardDisplay: '2*x*cos(x**2)',
    studentQuestion: '请问这里为什么不能直接把外层 sin 求导写成 cos(x^2) 就结束？',
    status: 'pending',
    updatedAt: '10 分钟前',
  },
  {
    entryId: 'demo-vq-2',
    stem: '求函数 f(x) = x^3 的极值点 x。',
    problemType: 'extrema',
    standardDisplay: '无极值点 (none)',
    studentQuestion: '我算出来 f\'(0)=0，为什么系统提示没有极值点？',
    status: 'verified',
    teacherComment: 'x=0 只是驻点，因为 f\'(x)=3x² 在 0 左右均大于 0 未发生变号，曲线单调递增，已核验 SymPy 结论准确。',
    updatedAt: '昨天',
  },
]

export function getDemoTeacherAnalytics(includeDemoClass = true): TeacherAnalytics {
  if (!includeDemoClass) {
    return {
      totalAttempts: 18,
      activeStudentsMock: 1,
      overallAccuracy: 0.78,
      byProblemType: [
        { problemType: 'derivative', label: '求导与链式法则', accuracy: 0.75, redMarkCount: 2 },
        { problemType: 'extrema', label: '单调性与极值', accuracy: 0.8, redMarkCount: 1 },
        { problemType: 'inflection', label: '凹凸与拐点', accuracy: 0.83, redMarkCount: 1 },
        { problemType: 'definite_integral', label: '定积分计算', accuracy: 0.74, redMarkCount: 2 },
      ],
      topMistakes: [
        { tag: '链式法则漏乘内层导数', count: 3, ratio: 0.5 },
        { tag: '分部积分上下限符号遗漏', count: 2, ratio: 0.33 },
        { tag: '驻点未验左右变号', count: 1, ratio: 0.17 },
      ],
      aiTeachingSuggestion:
        '当前个人记录中复合求导与定积分符号错误偏高，建议先复盘第 01/04 章微教材卡片并重做红印错题（AI 辅助建议，须由教师核验）。',
      dataNotice: '仅展示当前设备本地脱敏练习样本，不采集真实姓名或学号。',
      source: 'demo_fallback',
    }
  }
  return {
    totalAttempts: 128,
    activeStudentsMock: 42,
    overallAccuracy: 0.74,
    byProblemType: [
      { problemType: 'derivative', label: '求导与链式法则', accuracy: 0.68, redMarkCount: 19 },
      { problemType: 'extrema', label: '单调性与极值', accuracy: 0.72, redMarkCount: 14 },
      { problemType: 'inflection', label: '凹凸与拐点', accuracy: 0.79, redMarkCount: 9 },
      { problemType: 'definite_integral', label: '定积分计算', accuracy: 0.77, redMarkCount: 11 },
    ],
    topMistakes: [
      { tag: '链式法则漏乘内层导数', count: 16, ratio: 0.42 },
      { tag: '驻点未验二阶导直接判极值', count: 11, ratio: 0.29 },
      { tag: '定积分负面积与上下限符号误判', count: 8, ratio: 0.21 },
    ],
    aiTeachingSuggestion:
      '建议下节课前 10 分钟重点对比 sin(x²) 链式法则与 x³ 伪极值两类高频陷阱，并派发 3 题随堂挑战码巩固（AI 辅助建议，须由教师核验）。',
    dataNotice: '学情统计已脱敏处理，演示模式下融合 42 人合成班级样本，不涉及真实个人身份信息。',
    source: 'demo_fallback',
  }
}

export function loadLocalTasks(): TeacherTaskCode[] {
  try {
    const raw = window.localStorage.getItem(KEY_TASKS)
    if (raw) {
      const parsed = JSON.parse(raw) as TeacherTaskCode[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TEACHER_TASKS
}

export function saveLocalTask(task: TeacherTaskCode): TeacherTaskCode[] {
  const existing = loadLocalTasks().filter((t) => t.taskCode !== task.taskCode)
  const next = [task, ...existing]
  try {
    window.localStorage.setItem(KEY_TASKS, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function loadLocalVerifyQueue(): VerifyQueueItem[] {
  try {
    const raw = window.localStorage.getItem(KEY_VERIFY)
    if (raw) {
      const parsed = JSON.parse(raw) as VerifyQueueItem[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore
  }
  return DEFAULT_VERIFY_QUEUE
}

export function upsertLocalVerifyItem(item: VerifyQueueItem): VerifyQueueItem[] {
  const existing = loadLocalVerifyQueue().filter((v) => v.entryId !== item.entryId)
  const next = [item, ...existing]
  try {
    window.localStorage.setItem(KEY_VERIFY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function loadLocalLectures(): MicroLectureItem[] {
  try {
    const raw = window.localStorage.getItem(KEY_LECTURES)
    if (raw) {
      const parsed = JSON.parse(raw) as MicroLectureItem[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore
  }
  return DEFAULT_MICRO_LECTURES
}

export function upsertLocalLecture(item: MicroLectureItem): MicroLectureItem[] {
  const existing = loadLocalLectures().filter((l) => l.videoId !== item.videoId)
  const next = [item, ...existing]
  try {
    window.localStorage.setItem(KEY_LECTURES, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function buildDemoNotesExtract(): ExtractNotesResponse {
  return {
    title: '课堂板书提炼 · 复合求导与单调极值速记',
    keyPoints: [
      {
        heading: '复合函数链式求导',
        formulaLatex: "(f(g(x)))' = f'(g(x)) \\cdot g'(x)",
        summary: '识别外层与内层结构，对外层求导后必须乘以内层导数。',
        commonTrap: '易在根号或三角函数嵌套处漏乘内层因子。',
      },
      {
        heading: '多项式极值判别流程',
        formulaLatex: "f'(x_0)=0 \\;\\&\\; f''(x_0) \\neq 0",
        summary: '先找全部驻点，再通过二阶导符号或一阶导左右变号确认极大/极小值。',
        commonTrap: '容易把二阶导为 0 的驻点误判为极值点。',
      },
    ],
    suggestedProblems: [
      {
        tempId: 'note-p1',
        problemType: 'derivative',
        stem: '1. 根据板书例题练习：求 y = x^2 * exp(sin(x)) 的导数。',
        exprSympy: 'x**2 * exp(sin(x))',
        variable: 'x',
        llmDifficultyEstimate: 3,
        openingTaunt: '乘积法则叠链式法则，你的笔记记全了吗？',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
      {
        tempId: 'note-p2',
        problemType: 'extrema',
        stem: '2. 根据板书例题练习：求 f(x) = x^3 - 3*x^2 - 9*x + 5 的极值点 x。',
        exprSympy: 'x**3 - 3*x**2 - 9*x + 5',
        variable: 'x',
        llmDifficultyEstimate: 2,
        openingTaunt: '先分解导函数，再验证哪边是峰、哪边是谷。',
        unsupportedReason: '',
        aiUnverifiedSolution: '',
      },
    ],
    notice: 'AI 提炼结果须由师生核验，请仅拍摄自有课堂笔记或公开教学材料，遵守教材版权规范。',
    source: 'demo_fallback',
  }
}

export function buildDemoGeneratedLecture(topic: ProblemType, title: string, focusExpr: string): MicroLectureItem {
  const safeExpr = focusExpr.trim() || (topic === 'derivative' ? 'sin(x**2)' : topic === 'definite_integral' ? 'x*sin(x)' : 'x**3 - 3*x**2')
  const topicNames: Record<ProblemType, string> = {
    derivative: '复合函数求导',
    higher_derivative: '高阶导数推演',
    extrema: '单调性与极值判别',
    inflection: '曲线凹凸与拐点',
    definite_integral: '定积分与牛顿-莱布尼茨',
    indefinite_integral: '不定积分与换元分部',
    limit: '极限与洛必达法则',
  }
  return {
    videoId: `mv-ai-${Date.now().toString(36)}`,
    title: title.trim() || `30 秒讲透 ${topicNames[topic]}`,
    topic,
    sourceType: 'ai_storyboard',
    teacherVerified: false,
    updatedAt: new Date().toLocaleDateString('zh-CN'),
    notice: 'AI 生成的微课分镜脚本，须经教师核验后正式发布给学生。',
    scenes: [
      {
        durationSec: 6,
        heading: '第 1 幕 · 审题与结构拆解',
        latex: `\\text{核心表达式：}\\; f(x) = ${safeExpr.replace(/\*\*/g, '^')}`,
        narration: `先不要急着动笔硬算，我们先把 ${topicNames[topic]} 里的核心表达式结构拆清楚，找出最容易踩坑的地方。`,
        callout: '先拆结构，再选定理',
      },
      {
        durationSec: 7,
        heading: '第 2 幕 · 关键定理与推演步骤',
        latex:
          topic === 'derivative'
            ? "y' = f'(g(x))\\cdot g'(x)"
            : topic === 'definite_integral'
              ? '\\int_a^b f(x)\\,dx = F(b) - F(a)'
              : topic === 'inflection'
                ? "f''(x_0)=0 \\;\\text{且左右异号}"
                : "f'(x_0)=0 \\;\\text{且 } f''(x_0)\\neq 0",
        narration: '套用对应的核心定理逐步展开，每一步都保留括号和负号，最后交由 SymPy 符号引擎做等价验算。',
        callout: 'SymPy 负责数学真值验算，AI 仅辅助讲解',
      },
      {
        durationSec: 6,
        heading: '第 3 幕 · 复盘检查清单',
        latex: '\\text{检查：定义域} \\;\\to\\; \\text{符号与系数} \\;\\to\\; \\text{特值代入自检}',
        narration: '写完答案花 5 秒代一个简单特值检查符号，就能避开百分之八十的粗心红印。',
        callout: '教师可在此下方微调台词后点击核验发布',
      },
    ],
  }
}
