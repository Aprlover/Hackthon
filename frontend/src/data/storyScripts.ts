import type { ProblemType } from '../types'

export type CutsceneSpeaker = 'hero' | 'rival' | 'narrator'
export type HeroMood = 'calm' | 'smug' | 'sweat' | 'angry'
export type RivalMood = 'smug' | 'angry' | 'panic' | 'defeat'

export interface CutsceneLine {
  speaker: CutsceneSpeaker
  speakerName: string
  mood: HeroMood | RivalMood
  text: string
}

export interface CutsceneChoice {
  prompt: string
  options: {
    label: string
    isInsight: boolean
    replyMood: HeroMood
    replyText: string
    buffText: string
  }[]
}

export interface CutsceneScript {
  id: string
  badge: string
  title: string
  subtitle: string
  isWorldBoss?: boolean
  teacherDirective?: string
  lines: CutsceneLine[]
  choice?: CutsceneChoice
}

export interface CampaignActMeta {
  actNo: string
  topic: ProblemType
  facilityName: string
  title: string
  bossName: string
  summary: string
  heroOpenings: string[]
  bossTaunts: string[]
  choice: CutsceneChoice
}

/**
 * 100% Data-Driven 7-Act Axiom Main Campaign.
 * Fixed narrative skeleton + 3 randomized personality variants per act (0ms instant variety!),
 * enhanced asynchronously in-battle by existing POST /api/stories AI personality polish.
 */
export const AXIOM_CAMPAIGN_ACTS: CampaignActMeta[] = [
  {
    actNo: '第一幕',
    topic: 'derivative',
    facilityName: '变化塔',
    title: '齿轮失速 · 链式法则之谜',
    bossName: '链式幽灵象',
    summary: '变化塔外层齿轮疯狂打滑，唯有补全每一层内层导数才能校准瞬时斜率。',
    heroOpenings: [
      '变化塔的切线指针全乱套了……哼，别以为把内层函数藏进括号里我就找不出来！',
      '检测到复合函数传动异常！先剥外层再乘内层导数，今天一定把变化塔修好。',
      '老师刚讲过的链式法则派上用场了——黑棋，接招吧！',
    ],
    bossTaunts: [
      '区区秩序修复者，连外层括号里藏着的 2x 都会漏乘吧？',
      '切线只要偏斜一度，整座变化塔就会陷入死循环！',
      '你写完 cos(x²) 就以为结束了吗？真正的陷阱还在内层！',
    ],
    choice: {
      prompt: '【战前直觉抉择】变化塔警报闪烁：求 (sin(x²))\' 时，最关键的一步是？',
      options: [
        {
          label: '先求外层 cos(x²)，再乘内层导数 2x',
          isInsight: true,
          replyMood: 'smug',
          replyText: '漂亮！外导内不变，再乘内层导——变化塔核心校准就绪！',
          buffText: '洞察加护：链式法则直觉已激活',
        },
        {
          label: '直接把 x² 替换成 2x 写成 cos(2x)',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '呜哇差点踩坑！记住外层求导时括号里的 x² 必须原样保留，最后再乘外面的 2x！',
          buffText: '避坑提示：外导内不变，乘在最外面',
        },
      ],
    },
  },
  {
    actNo: '第二幕',
    topic: 'higher_derivative',
    facilityName: '高阶共鸣塔',
    title: '二次回响 · 阶次迷宫',
    bossName: '阶次幻影马',
    summary: '只求一次导数无法平息高阶震荡，必须逐阶化简并盯紧内层系数幂次。',
    heroOpenings: [
      '一阶导数刚刚稳住，塔顶又传来二阶震荡波——看来得连续求导彻底压制！',
      '高阶导数最怕少求一阶，我会在草稿纸上标清 y\'、y\'\' 再出手。',
      '三角函数四阶循环、多项式逐阶降幂……共鸣规律已经被我看穿了！',
    ],
    bossTaunts: [
      '哈哈，只求了一阶导就想交卷？我的真身藏在二阶与三阶之后！',
      '每多求一阶，内层因子就会成倍暴涨，你的草稿纸跟得上吗？',
      '符号在正负之间反复横跳，一不留神就会算反！',
    ],
    choice: {
      prompt: '【战前直觉抉择】计算 (sin 2x)\'\'（二阶导数）时，系数会变成？',
      options: [
        {
          label: '每求一阶都乘 2，二阶结果是 -4 sin(2x)',
          isInsight: true,
          replyMood: 'smug',
          replyText: '没错！一阶出 2 cos(2x)，二阶再乘 2 且变负号得 -4 sin(2x)！',
          buffText: '洞察加护：高阶内层系数追踪就绪',
        },
        {
          label: '只变负号得 -2 sin(2x)',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '差一点！每一阶对 sin(2x)/cos(2x) 求导都要再乘一次内层 2，两阶一共乘 2² = 4 哦！',
          buffText: '避坑提示：复合高阶导每阶都要乘内层因子',
        },
      ],
    },
  },
  {
    actNo: '第三幕',
    topic: 'extrema',
    facilityName: '极值控制站',
    title: '伪峰迷雾 · 真假驻点',
    bossName: '伪驻点幻车',
    summary: '黑棋在水平切线处设下假山峰，唯有验证导数左右变号才能拆穿伪驻点。',
    heroOpenings: [
      '极值控制站的能量峰谷被迷雾遮住了……先令 f\'(x)=0 找出全部驻点再验真伪！',
      '切线水平不等于就是极值点，黑棋的小把戏休想骗过我。',
      '启动二阶导数扫描仪：负为极大峰、正为极小谷，开始排雷！',
    ],
    bossTaunts: [
      '看看 x³ 在 0 处的水平切线，是不是很像极值点？快填 0 吧！',
      '只解出 f\'(x)=0 就以为赢了？你忘了检验左右单调性变号！',
      '驻点成双成对出现，漏掉一个实根就算失守！',
    ],
    choice: {
      prompt: '【战前直觉抉择】f(x) = x³ 满足 f\'(0) = 0，那么 x = 0 是极值点吗？',
      options: [
        {
          label: '不是！f\'(x)=3x² ≥ 0 左右不变号，属于伪驻点',
          isInsight: true,
          replyMood: 'smug',
          replyText: '一眼识破黑棋陷阱！x³ 在 0 处只是水平台阶，左右都在递增，没有极值！',
          buffText: '洞察加护：伪驻点免疫已激活',
        },
        {
          label: '是极值点，因为一阶导等于 0',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '哎呀中计了！驻点只是候选点，必须检查左右一阶导是否真正从正变负或负变正！',
          buffText: '避坑提示：先找驻点，必检变号',
        },
      ],
    },
  },
  {
    actNo: '第四幕',
    topic: 'inflection',
    facilityName: '曲率廊道',
    title: '曲率断裂 · 拐点穿行',
    bossName: '曲率折跃后',
    summary: '廊道轨道弯曲方向突然反转，锁定二阶导穿零变号的真正拐点即可续接轨道。',
    heroOpenings: [
      '前方轨道从上凸急转成下凸！连求两次导，精准锁定二阶导变号点。',
      '像方向盘从左打切到右打那一瞬——只要找到 f\'\'(x) 变号点，就能接通曲率廊道！',
      '偶次重根不变号绝不是拐点，我可是记得清清楚楚。',
    ],
    bossTaunts: [
      'x⁴ 的二阶导在 0 处也等于 0 哦，猜猜看它是不是拐点？',
      '上凸与下凸交错折叠，算错一个符号就会冲出轨道！',
      '切线穿透曲线的刹那，你抓得住那个唯一坐标吗？',
    ],
    choice: {
      prompt: '【战前直觉抉择】判定 x₀ 为拐点，除了 f\'\'(x₀)=0（或不存在），还必须满足？',
      options: [
        {
          label: 'x₀ 左右两侧 f\'\'(x) 必须异号（凹凸切换）',
          isInsight: true,
          replyMood: 'smug',
          replyText: '完全正确！凹凸性真正切换才是真拐点，x⁴ 那种偶次重根直接淘汰！',
          buffText: '洞察加护：曲率变号雷达已启动',
        },
        {
          label: '只要 f\'\'(x₀)=0 就一定是拐点',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '小心偶次重根陷阱！比如 x⁴ 在 0 处二阶导 12x² ≥ 0 恒不变号，并不是拐点哦。',
          buffText: '避坑提示：拐点必看二阶导左右异号',
        },
      ],
    },
  },
  {
    actNo: '第五幕',
    topic: 'definite_integral',
    facilityName: '积分能源站',
    title: '有向能池 · 面积抵消之战',
    bossName: '负面积吞噬王',
    summary: '能源池正负电流在 x 轴上下交替，用牛顿-莱布尼茨与分部积分精准核算净能量。',
    heroOpenings: [
      '积分能源站的正负面积失衡了！先看对称性，再用牛顿-莱布尼茨公式 F(b)-F(a) 结算！',
      'x 轴下方贡献负面积——就像减速拉低位移，绝不能把符号算反。',
      '多项式配三角函数？按「反对幂指三」选 u，分部积分稳稳拿下！',
    ],
    bossTaunts: [
      '把上限和下限代反的笨蛋，每次都会送我一个相反数！',
      '以为面积永远是正的？x 轴下方的负能量会把你的结果清零！',
      '分部积分减掉负积分时，正负号最容易出错了！',
    ],
    choice: {
      prompt: '【战前直觉抉择】计算 ∫₀^π x sin x dx 时，分部积分应该把谁设为 u？',
      options: [
        {
          label: '设 u = x，dv = sin x dx（按反对幂指三，幂函数靠前）',
          isInsight: true,
          replyMood: 'smug',
          replyText: '干脆利落！u = x 求导直接降成 1，瞬间把复杂积分化简掉！',
          buffText: '洞察加护：反对幂指三选 u 已锁定',
        },
        {
          label: '设 u = sin x，dv = x dx',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '那样积分会把 x 升成 x²/2 越积越复杂！记住口诀「反对幂指三」，靠前的设 u！',
          buffText: '避坑提示：幂函数优先设 u',
        },
      ],
    },
  },
  {
    actNo: '第六幕',
    topic: 'indefinite_integral',
    facilityName: '原函数秘库',
    title: '逆向溯源 · 凑微分密室',
    bossName: '常数秘库守卫',
    summary: '从导函数逆推原函数族 F(x)+C，顺手求导反查即可百分百破密。',
    heroOpenings: [
      '原函数秘库需要逆向解密！先找谁的导数藏在外面凑微分，算完顺手求导反查！',
      '同一族原函数 F(x)+C 在同 x 处切线全平行——今天一口气全解开！',
      '系统会对我的答案自动求导验算，只要能还原回被积函数就 100% 破防！',
    ],
    bossTaunts: [
      '凑微分漏除内层系数 1/3 的人，永远打不开秘库大门！',
      '你敢顺手对自己的答案求一次导吗？错一个符号就会露馅！',
      '根式与三角代换交织，看看你的原函数能不能还原回我！',
    ],
    choice: {
      prompt: '【战前直觉抉择】求完不定积分后，怎么 100% 确认自己没漏系数或负号？',
      options: [
        {
          label: '对自己的答案顺手求一次导，看是否还原被积函数',
          isInsight: true,
          replyMood: 'smug',
          replyText: '最稳必杀技！求导比积分快十倍，反查一遍就能零失误通关！',
          buffText: '洞察加护：求导反查校验已开启',
        },
        {
          label: '凭感觉背公式直接提交',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '背公式最容易漏掉凑微分的倒数系数！花 5 秒求导反查，稳赢不亏！',
          buffText: '避坑提示：交卷前默算一次求导反查',
        },
      ],
    },
  },
  {
    actNo: '第七幕',
    topic: 'limit',
    facilityName: '无穷观测台',
    title: '终章边界 · 洞穿无穷迷雾',
    bossName: '无穷虚空君主',
    summary: '在 0/0 与 ∞/∞ 的奇点空洞前保持清醒，用等价无穷小、泰勒与洛必达直击极限真值。',
    heroOpenings: [
      '终于来到阿克西姆最高处的无穷观测台！先代入定型，再选最简破局法则。',
      '空洞处虽无定义，但左右路径仍指向唯一极限高度——无穷迷雾挡不住秩序！',
      '加减法慎用等价无穷小，遇到高阶抵消就上泰勒展开，准备决战！',
    ],
    bossTaunts: [
      '0 比 0 的深渊里，谁把 sin x - x 直接换成 x - x = 0，谁就会坠落！',
      '不是未定式也盲目用洛必达的人，注定迷失在无穷边界！',
      '来吧，在 x 趋近 0 与无穷的尽头，证明你配得上秩序修复者之名！',
    ],
    choice: {
      prompt: '【终章直觉抉择】算 lim(x→0) (sin x - x)/x³ 时，能直接把 sin x 替换成 x 吗？',
      options: [
        {
          label: '不能！加减低阶抵消，须用泰勒展开或洛必达法则',
          isInsight: true,
          replyMood: 'smug',
          replyText: '绝佳判断！sin x = x - x³/6 + o(x³)，留住三次主项立刻洞穿极限 -1/6！',
          buffText: '洞察加护：终章泰勒视界已开启',
        },
        {
          label: '可以，替换后分子等于 0 所以极限是 0',
          isInsight: false,
          replyMood: 'sweat',
          replyText: '经典终章大坑！等价无穷小只在乘除因子里安全，加减抵消必须展开到更高阶！',
          buffText: '避坑提示：加减相消用泰勒或洛必达',
        },
      ],
    },
  },
]

function pickVariant<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)] || items[0]
}

export function buildActCutscene(topic: ProblemType): CutsceneScript {
  const act = AXIOM_CAMPAIGN_ACTS.find((a) => a.topic === topic) || AXIOM_CAMPAIGN_ACTS[0]
  return {
    id: `act-${act.topic}`,
    badge: `${act.actNo} · ${act.facilityName}`,
    title: act.title,
    subtitle: act.summary,
    lines: [
      {
        speaker: 'rival',
        speakerName: act.bossName,
        mood: 'smug',
        text: pickVariant(act.bossTaunts),
      },
      {
        speaker: 'hero',
        speakerName: '汐 · 秩序校准师',
        mood: 'calm',
        text: pickVariant(act.heroOpenings),
      },
    ],
    choice: act.choice,
  }
}

/**
 * Teacher 6-digit classroom task code => Collaborative World Boss Raid intro!
 */
export function buildWorldBossCutscene(
  taskCode: string,
  battleTitle: string,
  teacherNote: string,
  totalProblems: number,
  primaryTopic: ProblemType,
): CutsceneScript {
  const act = AXIOM_CAMPAIGN_ACTS.find((a) => a.topic === primaryTopic) || AXIOM_CAMPAIGN_ACTS[0]
  const bossTitle = `世界 Boss · ${battleTitle}`
  const raidTaunts = [
    `全班秩序修复者集结完毕了吗？我是受口令【${taskCode}】唤醒的 ${totalProblems} 重护盾巨构，来共同破阵吧！`,
    `你们老师亲自下达了 ${totalProblems} 道微积分封印——只有全员独立验算通关，才能击溃我的护盾！`,
    `同源题阵已展开！别想抄近道，每一道题都将由 SymPy 符号核心严格仲裁！`,
  ]
  const heroReplies = [
    `收到老师下达的【${taskCode}】作战令！虽然是全班联合作战，但我这一局绝不拖后腿！`,
    `${totalProblems} 重护盾的世界 Boss 吗……正好检验我最近的微积分特训成果，出击！`,
    `全班同步攻坚同一组法则封印——先读清老师提示，稳扎稳打拿满星！`,
  ]

  return {
    id: `world-boss-${taskCode}`,
    badge: `世界 Boss 联合作战 · 口令 ${taskCode}`,
    title: bossTitle,
    subtitle: `全班共享同组 ${totalProblems} 道 SymPy 验算封印 · 各成员独立战局同步攻坚`,
    isWorldBoss: true,
    teacherDirective: teacherNote || '请先在草稿纸完整推导，核对符号与步骤后再提交攻击。',
    lines: [
      {
        speaker: 'rival',
        speakerName: bossTitle,
        mood: 'angry',
        text: pickVariant(raidTaunts),
      },
      {
        speaker: 'hero',
        speakerName: '汐 · 秩序校准师',
        mood: 'smug',
        text: pickVariant(heroReplies),
      },
    ],
    choice: act.choice,
  }
}

/**
 * Shattered Continent Reunion Epilogue Data (《万象裂陆 · 群汐合陆》)
 * Strictly preserves the 3 World Rules: only sourced records cross rifts,
 * never people/supplies — one unified continent still has only ONE Xi.
 */
export interface ParallelXiDispatch {
  code: string
  worldId: string
  subject: string
  nationName: string
  testimonyTitle: string
  artifact: string
  verifiedLine: string
  signature: string
}

export const PARALLEL_XI_DISPATCHES: ParallelXiDispatch[] = [
  {
    code: 'AX-02',
    worldId: 'entropy',
    subject: '物理',
    nationName: '熵火高地',
    testimonyTitle: '《半盏灯》',
    artifact: '实测功率计',
    verifiedLine: '已核对本地电源容量，仅点亮经实测可维持的半盏应急坡道灯。',
    signature: '汐',
  },
  {
    code: 'AX-03',
    worldId: 'cybermatrix',
    subject: 'Python',
    nationName: '矩阵特区',
    testimonyTitle: '《没有响的那一声》',
    artifact: '来源签名终端',
    verifiedLine: '已区分“收到 0”与“未收到输入”，无来源回执全部拦截转待核实。',
    signature: '汐',
  },
  {
    code: 'AX-04',
    worldId: 'elementia',
    subject: '化学',
    nationName: '元素公国',
    testimonyTitle: '《两瓶同色的水》',
    artifact: '批次滴定仪',
    verifiedLine: '撤销跨界错配的储水放行单，仅发放本地批号与复检一致的净水。',
    signature: '汐',
  },
  {
    code: 'AX-05',
    worldId: 'babel',
    subject: '英语',
    nationName: '巴别列岛',
    testimonyTitle: '《等我说完》',
    artifact: '双频海港手台',
    verifiedLine: '停用录音自动代答，恢复各船队真人独立复诵位置与 Hold position。',
    signature: '汐',
  },
  {
    code: 'AX-06',
    worldId: 'chronos',
    subject: '历史',
    nationName: '时序书院',
    testimonyTitle: '《同一个签名》',
    artifact: '双页检档灯',
    verifiedLine: '两份分属不同支流的桥报原件均已并排锁存，禁止抹去矛盾篡改记录。',
    signature: '汐',
  },
  {
    code: 'AX-07',
    worldId: 'eden',
    subject: '生物',
    nationName: '伊甸林地',
    testimonyTitle: '《不该有的脚印》',
    artifact: '样方实勘尺',
    verifiedLine: '温室幼苗不代表整片湿地安全，已划出生态避让边界排除盲目穿行。',
    signature: '汐',
  },
  {
    code: 'AX-08',
    worldId: 'terra',
    subject: '地理',
    nationName: '万象山脉',
    testimonyTitle: '《最近的路》',
    artifact: '高程水准仪',
    verifiedLine: '已废止穿过积水旧河槽的“最短路径”，按等高线标定高地绕行路线。',
    signature: '汐',
  },
  {
    code: 'AX-09',
    worldId: 'ark',
    subject: '建筑学',
    nationName: '方舟桥城',
    testimonyTitle: '《桥没有忘记自己》',
    artifact: '桥头隔离开关',
    verifiedLine: '设计图纸不能证明断桥可靠，桥面继续封闭，替代通行与安置点已就绪。',
    signature: '汐',
  },
]

export interface ContinentEndingChoice {
  id: 'cooperate' | 'local_first' | 'two_logs' | 'own_dawn'
  code: string
  title: string
  subtitle: string
  epilogueLine: string
  tradeoff: string
}

export const CONTINENT_ENDING_CHOICES: ContinentEndingChoice[] = [
  {
    id: 'cooperate',
    code: 'A',
    title: '《各循其道》· 恢复九邦协作',
    subtitle: '公开带出处的冲突记录，逐邦独立复诵授权后重建渡界台协定',
    epilogueLine: '九邦重新共享信息、各自掌控本地设施。岑舟把第二只杯子递给终于归来的巡夜人，真实暖灯依次亮起。',
    tradeoff: '代价：协作必须等待各邦逐一确认，绝不再由中枢一键代办。',
  },
  {
    id: 'local_first',
    code: 'B',
    title: '《没有桥的一夜》· 先让当地人安全行动',
    subtitle: '暂停中央远程调度，由各邦居民按已核准高地路线先行疏散',
    epilogueLine: '岑舟问“等桥修好吗？”，汐答“孩子们先上坡，桥明天再看。”',
    tradeoff: '代价：暂失跨邦实时联动，后续复联需要重新铺设信标。',
  },
  {
    id: 'two_logs',
    code: 'C',
    title: '《两本航海志》· 留住双份真相',
    subtitle: '隔离自动调度，开放只读档案库并排留存两页历史原件',
    epilogueLine: '多年后，孩子们在同一抽屉看见两本航海志：一册写那天桥已通，另一册写这边后来改走新路。',
    tradeoff: '代价：不再恢复跨邦自动控制，档案只供后人对照参考。',
  },
  {
    id: 'own_dawn',
    code: 'D',
    title: '《各自天明》· 诚实留白的安全兜底',
    subtitle: '逐一隔离未核实远程链路，未确认者保持“待核实”而不粉饰',
    epilogueLine: '黑王说“报告还不完整。”汐合上典籍平静落笔：“把这句也写上。”',
    tradeoff: '代价：跨邦协作暂缓，但没有任何人再为虚假绿灯踏上断桥。',
  },
]

export interface UnchartedFrontierSpot {
  id: string
  name: string
  direction: string
  hint: string
  x: number
  y: number
}

export const UNCHARTED_FRONTIER_SPOTS: UnchartedFrontierSpot[] = [
  {
    id: 'frontier-nw',
    name: '西北迷雾远海',
    direction: '未知域 · Ⅰ',
    hint: '白雾深处隐约浮现古老商港轮廓，待后续玩家上传新学科地图拓荒',
    x: 19,
    y: 19,
  },
  {
    id: 'frontier-ne',
    name: '东北星罗外海',
    direction: '未知域 · Ⅱ',
    hint: '虚线海图指向未测绘的观星群岛，暂处于未知迷雾态',
    x: 82,
    y: 19,
  },
  {
    id: 'frontier-sw',
    name: '西南风帆遗岸',
    direction: '未知域 · Ⅲ',
    hint: '罗盘指针在此处轻颤，预留给师生共创上传扩展学科疆域',
    x: 15,
    y: 88,
  },
  {
    id: 'frontier-se',
    name: '东南断崖外境',
    direction: '未知域 · Ⅳ',
    hint: '方舟海湾之外的新大陆架，静待下一章未知剧情与自定义地图开启',
    x: 84,
    y: 89,
  },
]
