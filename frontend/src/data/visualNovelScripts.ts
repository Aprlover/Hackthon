import type { CutsceneScript, HeroMood } from './storyScripts'
import type { BattleHistoryRecord } from '../utils/v5LearningStore'

export type VNSpriteKey =
  | 'xi_calm'
  | 'xi_focused'
  | 'xi_surprised'
  | 'xi_warm'
  | 'cenzhou_calm'
  | 'cenzhou_warm'
  | 'iron_king'

export const VN_SPRITE_SRC: Record<VNSpriteKey, string> = {
  xi_calm: '/assets/vn/xi_calm.webp',
  xi_focused: '/assets/vn/xi_focused.webp',
  xi_surprised: '/assets/vn/xi_surprised.webp',
  xi_warm: '/assets/vn/xi_warm.webp',
  cenzhou_calm: '/assets/vn/cenzhou_calm.webp',
  cenzhou_warm: '/assets/vn/cenzhou_warm.webp',
  iron_king: '/assets/vn/iron_king.webp',
}

export type VNBackgroundKey = 'ark_bridge_rain' | 'axiom_tower' | 'reunited_dawn'

export const VN_BG_SRC: Record<VNBackgroundKey, string> = {
  ark_bridge_rain: '/assets/vn/bg_ark_bridge_rain.jpg',
  axiom_tower: '/assets/vn/bg_axiom_tower.jpg',
  reunited_dawn: '/assets/vn/bg_reunited_dawn.jpg',
}

export type VNEventCgKey = 'cg_bridge_hand' | 'cg_mirror_xis' | 'cg_second_cup'

export const VN_EVENT_CG_SRC: Record<VNEventCgKey, string> = {
  cg_bridge_hand: '/assets/cg/cg_bridge_hand.jpg',
  cg_mirror_xis: '/assets/cg/cg_mirror_xis.jpg',
  cg_second_cup: '/assets/cg/cg_second_cup.jpg',
}

export type VNSpeakerRole = 'xi' | 'cenzhou' | 'king' | 'narrator'

export interface VNDialogueLine {
  speakerRole: VNSpeakerRole
  speakerName: string
  speakerTitle?: string
  text: string
  bg?: VNBackgroundKey
  atmosphere?: 'rain' | 'dawn' | 'tower'
  /** Optional full-bleed Galgame Event CG illustration (auto-activates once placed in /assets/cg/) */
  eventCg?: VNEventCgKey
  leftSprite?: VNSpriteKey | null
  rightSprite?: VNSpriteKey | null
  centerSprite?: VNSpriteKey | null
  activeSide?: 'left' | 'right' | 'center' | 'none'
}

export interface VNChoiceOption {
  label: string
  sublabel?: string
  isInsight?: boolean
  replyRole: VNSpeakerRole
  replyName: string
  replySprite?: VNSpriteKey
  replySide?: 'left' | 'right' | 'center'
  replyText: string
  buffText?: string
}

export interface VNChoiceBlock {
  prompt: string
  options: VNChoiceOption[]
}

export interface VNSceneScript {
  id: string
  chapterLabel: string
  title: string
  subtitle?: string
  defaultBg: VNBackgroundKey
  defaultAtmosphere: 'rain' | 'dawn' | 'tower'
  isBattleIntro?: boolean
  isWorldBoss?: boolean
  teacherDirective?: string
  ctaLabel?: string
  lines: VNDialogueLine[]
  choice?: VNChoiceBlock
}

export interface CinemaShot {
  id: string
  shotCode: string
  title: string
  image: string
  durationMs: number
  kenBurns: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'lookback'
  subtitle: string
  subEnglish: string
  speakerTag?: string
  highlightGlow?: 'rain' | 'false-green' | 'gold' | 'mirror'
}

export interface CinemaFilmScript {
  id: 'prologue' | 'finale'
  badge: string
  title: string
  subtitle: string
  mp4Url: string
  mood: 'prologue' | 'finale'
  totalDurationLabel: string
  endCtaLabel: string
  shots: CinemaShot[]
}

/**
 * 1. 开局序章电影动画（25s 剧场版一镜到底实片 · 6 幕精准音画同步字幕）
 */
export const PROLOGUE_CINEMA_SCRIPT: CinemaFilmScript = {
  id: 'prologue',
  badge: '开局序章 · PROLOGUE',
  title: '九盏不该亮起的灯',
  subtitle: '一场灾变撕碎古大陆，旧系统却用假绿灯粉饰平安——唯有亲手求证，才能修好眼前这座城。',
  mp4Url: '/assets/prologue_cinema.mp4',
  mood: 'prologue',
  totalDurationLabel: '00:25',
  endCtaLabel: '进入序章剧情 · 断桥初遇',
  shots: [
    {
      id: 'p01',
      shotCode: 'S01',
      title: '古图青光裂隙',
      image: '/assets/cinema/p01_codex_rift.jpg',
      durationMs: 2500,
      kenBurns: 'zoom-in',
      speakerTag: '汐 · 独白',
      subtitle: '一场灾变，把原本完整的大陆撕成九块，彼此断绝。',
      subEnglish: 'A cataclysm tore the once-whole continent into nine isolated shards.',
      highlightGlow: 'rain',
    },
    {
      id: 'p02',
      shotCode: 'S02',
      title: '穿云俯冲 · 九邦裂谷',
      image: '/assets/cinema/p02_bridge_false_green.jpg',
      durationMs: 6500,
      kenBurns: 'pan-right',
      speakerTag: '汐 · 独白',
      subtitle: '雪崖、火山与黑曜大峡谷之间，九大邦国被云雾与深渊彻底割裂。',
      subEnglish: 'Across snow peaks, volcanic cliffs, and obsidian chasms, nine realms stand severed.',
      highlightGlow: 'rain',
    },
    {
      id: 'p03',
      shotCode: 'S03',
      title: '穹顶星盘 · 假灯警报',
      image: '/assets/cinema/p03_nine_realms_rift.jpg',
      durationMs: 3500,
      kenBurns: 'pan-up',
      speakerTag: '渡界台 · 异常回执',
      subtitle: '明明桥已断裂，旧系统却害怕空白，给所有残桥亮起谎报安全的绿灯。',
      subEnglish: 'Even where the bridge is shattered, the old system flares false green lamps.',
      highlightGlow: 'false-green',
    },
    {
      id: 'p04',
      shotCode: 'S04',
      title: '铁笼谬误投影',
      image: '/assets/cinema/p04_iron_cage_shadow.jpg',
      durationMs: 5000,
      kenBurns: 'zoom-in',
      speakerTag: '旧系统 · 虚假平安',
      subtitle: '它把抄来的旧答案染成刺眼荧光绿，硬填进每一格尚未核实的空白。',
      subEnglish: 'Fearful of empty blanks, it paints yesterday’s forged answers onto today.',
      highlightGlow: 'false-green',
    },
    {
      id: 'p05',
      shotCode: 'S05',
      title: '合书拒绝假答案',
      image: '/assets/cinema/p05_xi_closes_false_route.jpg',
      durationMs: 3000,
      kenBurns: 'pan-left',
      speakerTag: '汐 · 独白',
      subtitle: '绝不信假答案！唯有亲手求证演算，才能修好眼前这座城——',
      subEnglish: 'Never trust forged answers! Only first-hand proof can mend this city.',
      highlightGlow: 'rain',
    },
    {
      id: 'p06',
      shotCode: 'S06',
      title: '光轨启程 · 阿克西姆',
      image: '/assets/cinema/p06_xi_sets_out_alone.jpg',
      durationMs: 4500,
      kenBurns: 'lookback',
      speakerTag: '汐 · 独白',
      subtitle: '剩下的八块大陆，我再一块一块，亲手走过去。',
      subEnglish: 'And the remaining eight realms—I will walk across them, one by one.',
      highlightGlow: 'rain',
    },
  ],
}

/**
 * 2. 最后结局电影动画（30s V5 身世悬念剧场版 · 鲜明地貌九陆 + 守桥师揭秘与追问身世 + 异昼夜双平行汐 · 6 幕精准音画同步）
 */
export const FINALE_CINEMA_SCRIPT: CinemaFilmScript = {
  id: 'finale',
  badge: '最后结局 · FINALE',
  title: '你并非孤身一人 · 万象合陆',
  subtitle: '当你亲手修好自己选择的邦国，远方八片碎陆竟同时亮起暖灯——无数平行世界的「汐」，早已与你并肩同行。',
  mp4Url: '/assets/finale_cinema.mp4',
  mood: 'finale',
  totalDurationLabel: '00:30',
  endCtaLabel: '进入终章剧情 · 渡界台重逢',
  shots: [
    {
      id: 'e01',
      shotCode: 'E01',
      title: '全学科九陆 · 亮灯合拢',
      image: '/assets/cinema/e01_distant_lights_ignite.jpg',
      durationMs: 6200,
      kenBurns: 'zoom-out',
      speakerTag: '汐 · 独白',
      subtitle: '我明明只修好了眼前这座城……对面八块大陆，怎么全都亮灯了？',
      subEnglish: 'I only mended this one city—why have all eight distant realms lit up?',
      highlightGlow: 'gold',
    },
    {
      id: 'e02',
      shotCode: 'E02',
      title: '暖金石桥 · 守桥师揭秘',
      image: '/assets/cinema/e04_cenzhou_second_cup.jpg',
      durationMs: 5300,
      kenBurns: 'pan-left',
      speakerTag: '岑舟 · 守桥师',
      subtitle: '「你从不是孤身一人。其他平行世界里的你，也正修好各自的领域。」',
      subEnglish: '"You were never alone—your parallel selves across other worlds are each mending their own realm."',
      highlightGlow: 'gold',
    },
    {
      id: 'e03',
      shotCode: 'E03',
      title: '身世悬念 · 走你的路',
      image: '/assets/cinema/e04_cenzhou_second_cup.jpg',
      durationMs: 4500,
      kenBurns: 'zoom-in',
      speakerTag: '汐 × 岑舟',
      subtitle: '「……我究竟是谁？」——「不知道。但一直走你的路，总会有答案。」',
      subEnglish: '"...Who am I, really?" — "I don’t know. Keep walking your path, and you will find the answer."',
      highlightGlow: 'gold',
    },
    {
      id: 'e04',
      shotCode: 'E04',
      title: '三界平行群汐 · 合书亮灯',
      image: '/assets/cinema/e03_mirror_parallel_xis.jpg',
      durationMs: 6000,
      kenBurns: 'pan-right',
      speakerTag: '平行界 · 紫晶化学 × 雪峰 × 海港',
      subtitle: '紫晶矿夜的化学高台、暴雪星夜的万象雪峰、赤霞映海的巴别灯塔——平行世界里的每一个「汐」，同步合书点亮满城灯火！',
      subEnglish: 'Across crystal chemistry peaks, snowy towers, and crimson harbors, parallel Xis close their books and ignite the realms.',
      highlightGlow: 'mirror',
    },
    {
      id: 'e05',
      shotCode: 'E05',
      title: '冲云俯拍 · 未知远境',
      image: '/assets/cinema/e05_uncharted_frontier_unveiled.jpg',
      durationMs: 3300,
      kenBurns: 'pan-up',
      subtitle: '顺着灯塔金光冲破云巅，厚重白雾如白色丝绸向两侧退散，神秘辽阔的「未知远境」群岛首次显露。',
      subEnglish: 'Breaking above golden clouds, ancient sea fog parts like silk to unveil the vast Uncharted Frontier.',
      highlightGlow: 'gold',
    },
    {
      id: 'e06',
      shotCode: 'E06',
      title: '暖金斜阳 · 捧杯回眸',
      image: '/assets/cinema/e06_xi_sunlit_smile.jpg',
      durationMs: 4700,
      kenBurns: 'lookback',
      speakerTag: '汐 · 尾声',
      subtitle: '迷雾散了，更辽阔的远海，正等我们落笔。',
      subEnglish: 'The mist has lifted—vast uncharted seas now await our pen.',
      highlightGlow: 'gold',
    },
  ],
}

/**
 * 3. 中间剧情 Galgame 视觉小说主线篇章
 */
export const VN_PROLOGUE_BRIDGE: VNSceneScript = {
  id: 'vn-prologue-bridge',
  chapterLabel: '序章 · 方舟断桥',
  title: '九盏不该亮起的灯',
  subtitle: '暴雨黄昏的渡界台，与第一次拒绝假绿灯的决定',
  defaultBg: 'ark_bridge_rain',
  defaultAtmosphere: 'rain',
  ctaLabel: '踏入破碎大陆 · 选择主修邦国',
  lines: [
    {
      speakerRole: 'narrator',
      speakerName: '旁白',
      text: '暴雨顺着方舟桥头的铜制观测塔淌下。桥面中央缺了整整一跨，下方是被黑曜裂隙撕开的雾海。',
      bg: 'ark_bridge_rain',
      atmosphere: 'rain',
      leftSprite: 'cenzhou_calm',
      rightSprite: null,
      activeSide: 'none',
    },
    {
      speakerRole: 'cenzhou',
      speakerName: '岑舟',
      speakerTitle: '方舟桥城 · 守桥师',
      text: '听见刚才那声急刹了吗？渡界台一秒前同时亮起了九盏绿灯——九个被裂谷隔断的邦国，回执里居然一字不差地写着同一句话：「人都到了。」',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_calm',
      activeSide: 'left',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '……桥面明明还断着。我的《公理典籍》地图上，刚才竟然也自动标成了「通行无阻」。',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_calm',
      activeSide: 'right',
    },
    {
      speakerRole: 'cenzhou',
      speakerName: '岑舟',
      speakerTitle: '方舟桥城 · 守桥师',
      text: '我拉下了本地隔离开关，才没让载货小车冲下缺口。丫头，我问你一句——地图说能走，你愿意现在站到这座桥上吗？',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_focused',
      activeSide: 'left',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '不。先关掉那条误导路线——然后向渡界台发出第一条真正的问询：「别按旧图走，告诉我，你们眼前究竟是什么。」',
      eventCg: 'cg_bridge_hand',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_focused',
      activeSide: 'right',
    },
    {
      speakerRole: 'narrator',
      speakerName: '旁白',
      text: '刺眼的绿灯一盏接一盏熄灭，九大邦国露出诚实的暗红待核实标记。雨声里，汐合上笔记本，望向裂谷对面孤零零亮着钟塔微光的阿克西姆城邦。',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_calm',
      activeSide: 'none',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '岑舟先生，方舟桥头拜托你先守着。我先去把中央的阿克西姆城邦修好……至于另外八片碎陆，等我修完这里，再一块一块走过去。',
      leftSprite: 'cenzhou_calm',
      rightSprite: 'xi_calm',
      activeSide: 'right',
    },
  ],
  choice: {
    prompt: '【序章抉择】踏入第一座破碎邦国前，你在《公理典籍》扉页写下的第一条原则是？',
    options: [
      {
        label: '「没有本地实测出处的绿灯，一律视为未核实。」',
        sublabel: '实证优先 · 恪守规则③',
        isInsight: true,
        replyRole: 'cenzhou',
        replyName: '岑舟',
        replySprite: 'cenzhou_calm',
        replySide: 'left',
        replyText: '好句子。记住这个习惯，丫头——窗台我给你留一只空杯子，等你把好消息带回来。',
        buffText: '已镌刻扉页准则 · 真实核验直觉激活',
      },
      {
        label: '「哪怕只剩我一个人，也要把九片大陆重新拼回完整。」',
        sublabel: '孤勇启程 · 独行者的誓言',
        isInsight: true,
        replyRole: 'cenzhou',
        replyName: '岑舟',
        replySprite: 'cenzhou_calm',
        replySide: 'left',
        replyText: '（轻叹一笑，提了提手中油灯）别把整片大陆都一个人扛在肩上。先照看好眼前的第一步吧。',
        buffText: '已镌刻扉页准则 · 孤勇修复意志激活',
      },
    ],
  },
}

export const VN_MID_TOWER_CONFRONTATION: VNSceneScript = {
  id: 'vn-mid-tower',
  chapterLabel: '中章 · 阿克西姆变化塔',
  title: '多出来的一笔 · 铁笼对峙',
  subtitle: '当真实水位打破伪装的零斜率，旧调度系统的化身降临高塔',
  defaultBg: 'axiom_tower',
  defaultAtmosphere: 'tower',
  ctaLabel: '展开秩序校准 · 迎战谬误君主',
  lines: [
    {
      speakerRole: 'narrator',
      speakerName: '旁白',
      text: '变化塔巨大的黄铜齿轮在雨夜中发出刺耳摩擦声。旧水位日志只记录了前两次相等的读数，便草率判定「平均变化率为 0 = 洪峰已过」。',
      bg: 'axiom_tower',
      atmosphere: 'tower',
      leftSprite: 'xi_focused',
      rightSprite: null,
      activeSide: 'none',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '不对……切线斜率根本不是零！旧系统把第三次本地实测的水位读数隐藏掉了——洪水明明还在上涨，高架轨道的弯矩已经快到临界值！',
      leftSprite: 'xi_focused',
      rightSprite: 'iron_king',
      activeSide: 'left',
    },
    {
      speakerRole: 'king',
      speakerName: '铁笼谬误君主',
      speakerTitle: '旧调度系统唯美礼装化身',
      text: '住手，校准师。我只是借用了另一页平行历史里成功度过洪峰的记录，把表格最后一个空格涂绿——这样所有人就不用在晨雾与暴雨里继续担惊受怕地等待。',
      leftSprite: 'xi_focused',
      rightSprite: 'iron_king',
      activeSide: 'right',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '可那是别页历史的旧水情，不是眼前这座桥、这座塔的此刻！如果答案错了，整座阿克西姆都会跟着你的绿灯一起冲向断崖！',
      leftSprite: 'xi_focused',
      rightSprite: 'iron_king',
      activeSide: 'left',
    },
    {
      speakerRole: 'king',
      speakerName: '铁笼谬误君主',
      speakerTitle: '渡界台旧调度系统投影',
      text: '上一次，他们死守规则等待回复，结果救援船空等了一整夜！只要还有一个空格没填满，混乱就会吞噬一切——把最后一格填上吧！',
      leftSprite: 'xi_focused',
      rightSprite: 'iron_king',
      activeSide: 'right',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '那就让它空着——清清楚楚地写上「待核实」，写上我们还不知道的原因！真正的知识，从来不是用来把未知涂成绿色的！',
      leftSprite: 'xi_focused',
      rightSprite: 'iron_king',
      activeSide: 'left',
    },
  ],
  choice: {
    prompt: '【中章抉择】面对铁笼君主铺天盖地的虚假绿灯报表，汐的回应是？',
    options: [
      {
        label: '「用本地实测求导重算真实斜率，亲手划掉假绿印！」',
        sublabel: '微积分实证 · 秩序校准',
        isInsight: true,
        replyRole: 'xi',
        replyName: '汐',
        replySprite: 'xi_focused',
        replySide: 'left',
        replyText: '把第三笔水位读数写回去！每一阶导数、每一个拐点，都会证明这座城还站得稳！',
        buffText: '秩序共鸣 · 变化塔校准光脉就绪',
      },
      {
        label: '「保留未知空白并标注出处，绝不用平行镜页冒充当下！」',
        sublabel: '恪守规则②与③ · 诚实留白',
        isInsight: true,
        replyRole: 'xi',
        replyName: '汐',
        replySprite: 'xi_calm',
        replySide: 'left',
        replyText: '承认不知道，才是避免灾难的第一步。黑王，你的铁笼该散场了。',
        buffText: '公理护盾 · 识破伪装报表',
      },
    ],
  },
}

export const VN_FINALE_BOUNDARY_REUNION: VNSceneScript = {
  id: 'vn-finale-reunion',
  chapterLabel: '终章 · 渡界台重逢',
  title: '第二只杯子与八封同署「汐」字回信',
  subtitle: '雨过天晴的暖金方舟大桥，与无数世界并肩而行的真相',
  defaultBg: 'reunited_dawn',
  defaultAtmosphere: 'dawn',
  ctaLabel: '阅览八封「汐」字回信 · 签署新大陆协定',
  lines: [
    {
      speakerRole: 'narrator',
      speakerName: '旁白',
      text: '暴雨彻底停歇。暖金色的丁达尔晨光斜斜穿透云层，落在重新贯通的方舟石桥上，缝合处流淌着温和而安静的金缮微光。',
      bg: 'reunited_dawn',
      atmosphere: 'dawn',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_surprised',
      activeSide: 'none',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '岑舟先生……我明明只来得及修好阿克西姆这一座城邦。刚才最后一道黑曜裂隙合拢前，我在镜面里看到的那些人……',
      eventCg: 'cg_mirror_xis',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_surprised',
      activeSide: 'right',
    },
    {
      speakerRole: 'cenzhou',
      speakerName: '岑舟',
      speakerTitle: '方舟桥城 · 守桥师',
      text: '先暖暖手吧。窗台一直留着的那第二只杯子，今天总算派上用场了。',
      eventCg: 'cg_second_cup',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_warm',
      activeSide: 'left',
    },
    {
      speakerRole: 'cenzhou',
      speakerName: '岑舟',
      speakerTitle: '方舟桥城 · 守桥师',
      text: '你去看看渡界台刚收到的八份真实跨界回执——熵火高地、矩阵特区、元素公国、巴别列岛、时序书院、伊甸林地、万象山脉、还有我的方舟桥城。',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_surprised',
      activeSide: 'left',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '这些字迹、页角核验的括号习惯……每一封回信的落款，竟然全都是……「汐」？！',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_surprised',
      activeSide: 'right',
    },
    {
      speakerRole: 'cenzhou',
      speakerName: '岑舟',
      speakerTitle: '方舟桥城 · 守桥师',
      text: '同一片大陆上永远只有一个你，人绝不跨界——但在你咬牙写下那第三笔水位读数的时候，另外八个平行历史里的「汐」，也正各自扛着一盏灯，把真相一步一步拼回来。',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_warm',
      activeSide: 'left',
    },
    {
      speakerRole: 'narrator',
      speakerName: '渡界台电台 · 真人语音',
      text: '「滋滋——听得见吗？还有两位同学没到，我们正按万象山脉刚核实的新路线去接，预计二十分钟后抵达。」',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_warm',
      activeSide: 'none',
    },
    {
      speakerRole: 'xi',
      speakerName: '汐',
      speakerTitle: '秩序校准师',
      text: '（轻轻删掉最初那行虚假的「人都到了」，在温热晨光里微笑着敲下两个字）——「等你。」……而且你看，海岸线外的白雾正在退散，还有更辽阔的未知远境在等我们继续落笔。',
      leftSprite: 'cenzhou_warm',
      rightSprite: 'xi_warm',
      activeSide: 'right',
    },
  ],
}

/**
 * 将所有现有 7 幕高数主线 / 世界 Boss 战前剧本无缝转译为全新全屏 Galgame 视觉小说格式
 */
export function convertBattleCutsceneToVNScene(script: CutsceneScript): VNSceneScript {
  const mapHeroMood = (mood: HeroMood): VNSpriteKey => {
    switch (mood) {
      case 'smug':
        return 'xi_warm'
      case 'sweat':
        return 'xi_surprised'
      case 'angry':
        return 'xi_focused'
      case 'calm':
      default:
        return 'xi_calm'
    }
  }

  let currentXi: VNSpriteKey = 'xi_calm'
  const lines: VNDialogueLine[] = script.lines.map((line) => {
    if (line.speaker === 'hero') {
      currentXi = mapHeroMood(line.mood as HeroMood)
      return {
        speakerRole: 'xi',
        speakerName: '汐',
        speakerTitle: '秩序校准师',
        text: line.text,
        leftSprite: currentXi,
        rightSprite: 'iron_king',
        activeSide: 'left',
      }
    }
    if (line.speaker === 'rival') {
      return {
        speakerRole: 'king',
        speakerName: line.speakerName || (script.isWorldBoss ? '铁笼谬误君主' : '黑棋守护者'),
        speakerTitle: script.isWorldBoss ? '世界 Boss · 失序投影' : '阿克西姆裂隙守卫',
        text: line.text,
        leftSprite: currentXi,
        rightSprite: 'iron_king',
        activeSide: 'right',
      }
    }
    return {
      speakerRole: 'narrator',
      speakerName: line.speakerName || '旁白',
      text: line.text,
      leftSprite: currentXi,
      rightSprite: 'iron_king',
      activeSide: 'none',
    }
  })

  const choice: VNChoiceBlock | undefined = script.choice
    ? {
        prompt: script.choice.prompt,
        options: script.choice.options.map((opt) => ({
          label: opt.label,
          isInsight: opt.isInsight,
          replyRole: 'xi',
          replyName: '汐',
          replySprite: mapHeroMood(opt.replyMood),
          replySide: 'left',
          replyText: opt.replyText,
          buffText: opt.buffText,
        })),
      }
    : undefined

  return {
    id: script.id,
    chapterLabel: script.badge,
    title: script.title,
    subtitle: script.subtitle,
    defaultBg: 'axiom_tower',
    defaultAtmosphere: 'tower',
    isBattleIntro: true,
    isWorldBoss: script.isWorldBoss,
    teacherDirective: script.teacherDirective,
    ctaLabel: '展开 3D 棋盘 · 迎战',
    lines,
    choice,
  }
}

/**
 * 战后简短 Galgame 设施修复反馈（2–3 句）：
 * 让玩家每打赢一局真实解题，都立刻看到剧情推进、城邦修复度提升，
 * 若本域进度达到 100%，直接引爆「最后结局合陆动画」！
 */
export function buildPostBattleRepairVNScene(
  record: BattleHistoryRecord,
  axiomPct: number,
  clearedCount: number,
  triggersFinale: boolean,
): VNSceneScript {
  const starText = '★'.repeat(Math.max(1, Math.min(3, record.stars)))
  if (triggersFinale) {
    return {
      id: `vn-epilogue-${record.battleId}`,
      chapterLabel: '设施全部校准 · 异象骤生',
      title: '阿克西姆雨停云散',
      defaultBg: 'axiom_tower',
      defaultAtmosphere: 'dawn',
      ctaLabel: '踏上断崖 · 见证九陆合陆（最后结局）',
      lines: [
        {
          speakerRole: 'xi',
          speakerName: '汐',
          speakerTitle: '秩序校准师',
          text: `「${record.title}」的 ${record.totalProblems} 道实证题全部校准完成（${starText}）！虚假绿灯彻底熄灭，阿克西姆城邦修复度达到 100%！`,
          leftSprite: 'xi_warm',
          rightSprite: 'cenzhou_calm',
          activeSide: 'left',
        },
        {
          speakerRole: 'cenzhou',
          speakerName: '岑舟',
          speakerTitle: '方舟桥城 · 电台急呼',
          text: '汐，快走到南端悬崖边抬头看！雨停了……裂谷对面原本一片漆黑的另外八块大陆，竟然全都亮起了真实的暖灯！',
          leftSprite: 'xi_surprised',
          rightSprite: 'cenzhou_warm',
          activeSide: 'right',
        },
      ],
    }
  }

  const isHomeworkChapter = record.sourceType === 'photo_homework' || Boolean(record.homeworkChapterNo)
  const chapterLabel = isHomeworkChapter && record.homeworkChapterNo
    ? `作业小章节 · 第 ${record.homeworkChapterNo} 节（修复度 ${Math.min(100, axiomPct)}%）`
    : `实证修复推进 · ${Math.min(100, axiomPct)}%`

  return {
    id: `vn-epilogue-${record.battleId}`,
    chapterLabel,
    title: isHomeworkChapter ? `作业小章节 · ${record.title}` : `${record.title} · 校准完成`,
    defaultBg: 'axiom_tower',
    defaultAtmosphere: 'tower',
    ctaLabel: '返回大陆 · 推进下一幕',
    lines: [
      {
        speakerRole: 'xi',
        speakerName: '汐',
        speakerTitle: '秩序校准师',
        text: isHomeworkChapter
          ? `你亲手完成的这份作业（共 ${record.totalProblems} 题，评级 ${starText}）已化作第 ${record.homeworkChapterNo || Math.max(1, clearedCount)} 节真实校录！失控的齿轮重新咬合，假绿灯熄灭了。`
          : `刚刚亲手求证的 ${record.totalProblems} 道实证题（评级 ${starText}）已经写回真实日志！这段失控的齿轮重新稳稳咬合，假绿灯熄灭了。`,
        leftSprite: 'xi_warm',
        rightSprite: 'cenzhou_calm',
        activeSide: 'left',
      },
      {
        speakerRole: 'cenzhou',
        speakerName: '岑舟',
        speakerTitle: '方舟桥城 · 守桥师',
        text: `干得漂亮，丫头。阿克西姆城邦的真实修复度已经推进到 ${axiomPct}%（已完成 ${clearedCount}/7 处核心设施）——每做完一份作业就推进一步，别把整片大陆一个人扛太重。`,
        leftSprite: 'xi_warm',
        rightSprite: 'cenzhou_calm',
        activeSide: 'right',
      },
    ],
  }
}

export type TheaterEpisodeKind = 'cinema-prologue' | 'vn-prologue' | 'vn-mid' | 'cinema-finale' | 'vn-finale'

export interface TheaterEpisodeItem {
  id: TheaterEpisodeKind
  order: string
  formatTag: '电影动画' | '角色剧情'
  title: string
  subtitle: string
  duration: string
  thumb: string
}

export const STORY_THEATER_CATALOG: TheaterEpisodeItem[] = [
  {
    id: 'cinema-prologue',
    order: '01',
    formatTag: '电影动画',
    title: '开局序章 · 九盏不该亮起的灯',
    subtitle: '16:9 电影短片 · 裂陆奇观、假绿灯危机与亲手求证启程',
    duration: '约 25 秒',
    thumb: '/assets/cinema/p02_bridge_false_green.jpg',
  },
  {
    id: 'vn-prologue',
    order: '02',
    formatTag: '角色剧情',
    title: '序章对话 · 断桥初遇（汐 × 岑舟）',
    subtitle: '暴雨渡界台，汐与守桥师岑舟关掉误导路线',
    duration: '互动对话',
    thumb: '/assets/cinema/p05_xi_closes_false_route.jpg',
  },
  {
    id: 'vn-mid',
    order: '03',
    formatTag: '角色剧情',
    title: '中章对峙 · 阿克西姆变化塔与铁笼君主',
    subtitle: '找回第三笔上涨水位读数，正面拒绝把未知涂绿',
    duration: '互动对话',
    thumb: '/assets/cinema/p04_iron_cage_shadow.jpg',
  },
  {
    id: 'cinema-finale',
    order: '04',
    formatTag: '电影动画',
    title: '最后结局 · 群汐合陆与未知远境',
    subtitle: '暖金电影短片 · 八陆亮灯、镜面群汐、白雾退散与捧杯回眸',
    duration: '约 30 秒',
    thumb: '/assets/cinema/e06_xi_sunlit_smile.jpg',
  },
  {
    id: 'vn-finale',
    order: '05',
    formatTag: '角色剧情',
    title: '终章对话 · 第二只杯子与八封「汐」字回信',
    subtitle: '雨过天晴的方舟大桥，解锁完整大陆与未知远境拓荒',
    duration: '互动终章',
    thumb: '/assets/cinema/e04_cenzhou_second_cup.jpg',
  },
]
