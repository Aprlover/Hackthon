/**
 * Comprehensive Automated Verification Suite for Frontend v6 Engines
 * Compiles real TypeScript source modules on the fly using bundled esbuild
 * and executes strict behavioral, mathematical, edge-case, and security assertions.
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from '../node_modules/esbuild/lib/main.js'
import JSZip from '../node_modules/jszip/dist/jszip.min.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_ROOT = path.resolve(__dirname, '..')
const SRC_ROOT = path.join(FRONTEND_ROOT, 'src')
const CACHE_BASE = path.join(FRONTEND_ROOT, 'node_modules', '.cache')
fs.mkdirSync(CACHE_BASE, { recursive: true })
const TMP_DIR = fs.mkdtempSync(path.join(CACHE_BASE, 'axiom-fe-test-'))

// Minimal deterministic browser globals mock for Node test runtime
const memStorage = () => {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  }
}

globalThis.localStorage = memStorage()
globalThis.sessionStorage = memStorage()
globalThis.window = {
  localStorage: globalThis.localStorage,
  sessionStorage: globalThis.sessionStorage,
  location: { hostname: 'localhost', origin: 'http://localhost:5173', pathname: '/', hash: '', search: '' },
  isSecureContext: true,
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
}

async function loadTsModule(relSrcPath) {
  const entry = path.join(SRC_ROOT, relSrcPath)
  const outFile = path.join(TMP_DIR, `${relSrcPath.replace(/[\\/]/g, '_')}.mjs`)
  await build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    external: ['react', 'react-dom', 'lucide-react', 'katex', 'jszip', 'pdfjs-dist', 'pdfjs-dist/*'],
    loader: { '.ts': 'ts', '.tsx': 'tsx' },
  })
  return import(pathToFileURL(outFile).href)
}

let passed = 0
let failed = 0

async function runTest(name, fn) {
  try {
    await fn()
    console.log(`  PASS  ${name}`)
    passed++
  } catch (err) {
    console.error(`  FAIL  ${name}`)
    console.error(`        ${err instanceof Error ? err.stack || err.message : String(err)}`)
    failed++
  }
}

console.log('\n=== Axiom Frontend v6 Deep Verification Suite ===\n')

// 1. Architecture 2D Direct Stiffness Method Truss Solver (Real Static Equilibrium Math!)
const { solveTruss2D } = await loadTsModule('components/minigames/ArchitectureTrussGame.tsx')

await runTest('Truss DSM: unbraced deck beams collapse (singular stiffness matrix)', () => {
  const deckOnly = [
    { a: 0, b: 1, isRoad: true },
    { a: 1, b: 2, isRoad: true },
    { a: 2, b: 3, isRoad: true },
  ]
  const res = solveTruss2D(deckOnly, 0.5)
  assert.equal(res.stable, false, 'Unbraced deck must be kinematically unstable')
  assert.equal(res.safetyFactor, 0)
})

await runTest('Truss DSM: unbraced quadrilateral mechanism collapses', () => {
  const quad = [
    { a: 0, b: 1, isRoad: true },
    { a: 1, b: 2, isRoad: true },
    { a: 2, b: 3, isRoad: true },
    { a: 0, b: 4 },
    { a: 4, b: 5 },
    { a: 5, b: 6 },
    { a: 6, b: 3 },
  ]
  const res = solveTruss2D(quad, 0.5)
  assert.equal(res.stable, false, 'Quadrilateral without diagonal triangulation must be unstable')
})

await runTest('Truss DSM: complete Warren truss satisfies static equilibrium (bottom tension > 0, top compression < 0, SF > 1.2)', () => {
  const warren = [
    { a: 0, b: 1, isRoad: true },
    { a: 1, b: 2, isRoad: true },
    { a: 2, b: 3, isRoad: true },
    { a: 0, b: 4 },
    { a: 4, b: 1 },
    { a: 1, b: 5 },
    { a: 5, b: 2 },
    { a: 2, b: 6 },
    { a: 6, b: 3 },
    { a: 4, b: 5 },
    { a: 5, b: 6 },
  ]
  const res = solveTruss2D(warren, 0.5)
  assert.equal(res.stable, true, `Expected stable Warren truss, got: ${res.reason}`)
  assert.ok(res.safetyFactor >= 1.2, `Expected SF >= 1.2, got ${res.safetyFactor}`)
  assert.ok(res.maxMidDeflectionMm > 0 && res.maxMidDeflectionMm < 40, `Unexpected deflection ${res.maxMidDeflectionMm}mm`)

  // Verify authentic physics: bottom deck chords MUST be in Tension (+), top chords MUST be in Compression (-)
  const f01 = res.axialForcesKn.get('0-1')
  const f12 = res.axialForcesKn.get('1-2')
  const f23 = res.axialForcesKn.get('2-3')
  const f45 = res.axialForcesKn.get('4-5')
  const f56 = res.axialForcesKn.get('5-6')
  assert.ok(f01 > 10 && f12 > 10 && f23 > 10, `Bottom deck chords must be in tension: ${f01}, ${f12}, ${f23}`)
  assert.ok(f45 < -10 && f56 < -10, `Top chords must be in compression: ${f45}, ${f56}`)
  // Symmetry check at mid-span x = 0.5: left & right symmetric members must match within 0.5 kN!
  assert.ok(Math.abs(f01 - f23) < 0.5, `Expected symmetric bottom chord forces, got ${f01} vs ${f23}`)
  assert.ok(Math.abs(f45 - f56) < 0.5, `Expected symmetric top chord forces, got ${f45} vs ${f56}`)

  // Full bridge traversal sweep (x = 0.20..0.80): must remain stable with SF >= 1.2 at EVERY truck position!
  for (const tx of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) {
    const stepRes = solveTruss2D(warren, tx)
    assert.equal(stepRes.stable, true, `Warren truss failed at truckX=${tx}: ${stepRes.reason}`)
    assert.ok(stepRes.safetyFactor >= 1.2, `Expected SF >= 1.2 at truckX=${tx}, got ${stepRes.safetyFactor}`)
  }
})

// 2. TeaHouse Store: Strict Descending Sort by (likes + bookmarks) & Share Code Round-Trip
const teahouse = await loadTsModule('utils/teahouseStore.ts')

await runTest('TeaHouse: strict descending sort by likes + bookmarks', () => {
  const sample = [
    { id: 'a', likes: 10, bookmarks: 5 }, // heat 15
    { id: 'b', likes: 8, bookmarks: 20 }, // heat 28
    { id: 'c', likes: 0, bookmarks: 0 }, // heat 0
    { id: 'd', likes: 15, bookmarks: 0 }, // heat 15 (tie with a -> higher likes wins)
    { id: 'e', likes: 20, bookmarks: 12 }, // heat 32
  ]
  const sorted = teahouse.sortTeaHousePostsByHeat(sample)
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['e', 'b', 'd', 'a', 'c'],
  )
})

await runTest('TeaHouse: AXIOM-TEA share code encode/decode round-trip + rejects malformed codes', () => {
  const post = {
    id: 'p1',
    author: '化学系·林汐',
    worldId: 'elementia',
    topic: 'general',
    category: 'video',
    title: '酸碱滴定误差秒杀',
    content: '滴定管未润洗结果偏高',
    formula: 'c = c_0 (V_2 - V_1) / V',
    videoUrl: 'https://www.bilibili.com/video/BV1qW411N7FU?p=2',
    likes: 12,
    bookmarks: 9,
    createdAt: '今天',
  }
  const code = teahouse.encodeTeaHouseCode(post)
  assert.ok(code.startsWith('AXIOM-TEA:'))
  const decoded = teahouse.decodeTeaHouseCode(code)
  assert.equal(decoded.title, post.title)
  assert.equal(decoded.worldId, 'elementia')
  assert.equal(decoded.videoBvid, 'BV1qW411N7FU')
  assert.throws(() => teahouse.decodeTeaHouseCode('INVALID-CODE'), /AXIOM-TEA:/)
  assert.equal(teahouse.extractBilibiliBvid('https://example.com/no-bv'), undefined)
})

await runTest('TeaHouse Security: blocks javascript:/data: XSS URLs in share codes & URL sanitizer', () => {
  assert.equal(teahouse.sanitizeSafeExternalUrl('javascript:alert(1)'), undefined)
  assert.equal(teahouse.sanitizeSafeExternalUrl('data:text/html,<script>alert(1)</script>'), undefined)
  assert.equal(teahouse.sanitizeSafeExternalUrl('https://www.bilibili.com/video/BV1qW411N7FU'), 'https://www.bilibili.com/video/BV1qW411N7FU')
  assert.equal(teahouse.sanitizeSafeExternalUrl('/api/teacher/videos/1/stream'), '/api/teacher/videos/1/stream')

  const xssPost = {
    id: 'xss',
    author: 'attacker',
    worldId: 'axiom',
    topic: 'general',
    category: 'video',
    title: 'XSS测试',
    content: '测试恶意协议拦截',
    videoUrl: 'javascript:alert(1)',
    likes: 1,
    bookmarks: 1,
    createdAt: 'now',
  }
  const decoded = teahouse.decodeTeaHouseCode(teahouse.encodeTeaHouseCode(xssPost))
  assert.equal(decoded.videoUrl, undefined, 'javascript: URL MUST be stripped during AXIOM-TEA decode')
})

// 3. Game Forge Store: 4 Deterministic Mechanics, Natural-Language Iteration, HTML5 Sandbox & Share Code
const gameForge = await loadTsModule('utils/gameForgeStore.ts')

await runTest('Game Forge: compiles all 5 knowledge-in-rules mechanics cleanly with authentic subject packs', () => {
  const cases = [
    { templateId: 'terminal_lab', topicPrompt: '教我Python中print(打印的用法)' },
    { templateId: 'order_duel', topicPrompt: '' },
    { templateId: 'param_balance', topicPrompt: '合成氨勒夏特列平衡温压调控' },
    { templateId: 'forensics_scan', topicPrompt: '微积分导数与极限高频陷阱鉴证' },
    { templateId: 'sop_sim', topicPrompt: 'PCR 基因扩增热循环操作' },
  ]
  for (const tc of cases) {
    const g = gameForge.compileDeterministicGame({
      topicPrompt: tc.topicPrompt,
      templateId: tc.templateId,
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    })
    assert.ok(g.id && g.title && g.dslSpec.objective)
    assert.equal(g.isOfflineUnmatched, false, `Expected matched builtin pack for ${tc.templateId}`)
    if (tc.templateId === 'terminal_lab') {
      assert.ok(g.dslSpec.terminalTasks.length >= 4)
      assert.ok(g.dslSpec.terminalTasks.some((t) => /sep=/.test(t.options.map((o) => o.code).join(' '))))
    }
    if (tc.templateId === 'order_duel') assert.ok(g.dslSpec.duelRounds.length >= 3)
    if (tc.templateId === 'param_balance') assert.ok(g.dslSpec.balanceSpec.targetA.length === 2)
    if (tc.templateId === 'forensics_scan') assert.ok(g.dslSpec.forensicsClues.filter((c) => c.isFault).length >= 2)
    if (tc.templateId === 'sop_sim') assert.ok(g.dslSpec.sopSteps.length >= 4)
  }
})

await runTest('Game Forge Honesty Guardrail: Python print() recommends terminal_lab & unknown offline niche topic NEVER emits generic filler', () => {
  assert.equal(gameForge.recommendMechanicForPrompt('教我Python中print(打印的用法)', 'cybermatrix'), 'terminal_lab')
  const printDuel = gameForge.compileDeterministicGame({
    topicPrompt: '教我打印的用法',
    worldId: 'cybermatrix',
    subject: 'Python',
    templateId: 'order_duel',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  assert.equal(printDuel.isOfflineUnmatched, false)
  assert.ok(printDuel.dslSpec.duelRounds.some((r) => /sep/.test(r.leftLabel)))

  const niche = gameForge.compileDeterministicGame({
    topicPrompt: '教我弹吉他七和弦即兴伴奏',
    templateId: 'order_duel',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  assert.equal(niche.isOfflineUnmatched, true)
  const serialized = JSON.stringify(niche.dslSpec)
  assert.equal(/仅凭单一特例|控制变量/.test(serialized), false, 'MUST NEVER emit generic boilerplate filler for unmatched topics')
})

await runTest('Game Forge AI JSON Validator & Sandbox Error Bridge: validates terminal_lab JSON and injects AXIOM_GAME_ERROR', () => {
  const valid = gameForge.validateAiDslSpec(
    {
      objective: '练习 Python 字符串格式化',
      ruleBanner: 'f-string 实时终端',
      terminalTasks: [
        {
          missionTitle: '任务1',
          codeTemplate: 'print(____)',
          expectedOutput: 'Hi-Py',
          options: [
            { code: '"Hi", "Py", sep="-"', actualOutput: 'Hi-Py', isCorrect: true, explanation: 'sep控制分隔' },
            { code: '"Hi", "Py", end="-"', actualOutput: 'Hi Py-', isCorrect: false, explanation: 'end控制结尾' },
          ],
        },
        {
          missionTitle: '任务2',
          codeTemplate: 'print(____)',
          expectedOutput: '3.14',
          options: [
            { code: 'f"{3.1415:.2f}"', actualOutput: '3.14', isCorrect: true, explanation: '保留两位小数' },
            { code: '"{3.1415:.2f}"', actualOutput: '{3.1415:.2f}', isCorrect: false, explanation: '缺少f前缀' },
          ],
        },
      ],
    },
    'terminal_lab',
    1.0,
  )
  assert.ok(valid && valid.terminalTasks.length === 2)

  const wrapped = gameForge.injectSandboxErrorBridge('<!doctype html><html><head><title>T</title></head><body></body></html>')
  assert.ok(wrapped.includes('AXIOM_GAME_ERROR'))
  assert.ok(wrapped.includes('unhandledrejection'))
})

await runTest('Game Forge: natural-language refinement updates difficulty, art style & adds duel rule', () => {
  const base = gameForge.compileDeterministicGame({
    topicPrompt: 'Python 算法复杂度对决',
    templateId: 'order_duel',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  const origRounds = base.dslSpec.duelRounds.length
  const refined = gameForge.refineDeterministicGame(base, '加难速度改成复古街机风格并加一题：哈希冲突处理')
  assert.equal(refined.difficulty, 'master')
  assert.equal(refined.artStyle, 'pixel_arcade')
  assert.equal(refined.dslSpec.duelRounds.length, origRounds + 1)
})

await runTest('Game Forge: Engine B local HTML5 synthesizer escapes </script> and includes AXIOM_GAME_RESULT bridge', () => {
  const g = gameForge.compileDeterministicGame({
    topicPrompt: '测试 </script><script>alert(1)</script> 注入防御',
    templateId: 'order_duel',
    artStyle: 'lab_glass',
    difficulty: 'standard',
  })
  const html = gameForge.synthesizeStandaloneHtml5Game(g)
  assert.ok(html.includes('AXIOM_GAME_RESULT'))
  assert.ok(!html.includes('</script><script>alert(1)'), 'Must escape embedded </script> sequences in JSON payload')

  // Verify Engine B preserves sop_sim & terminal_lab & has no 步骤一/二/三/四 spoilers + refine clears stale htmlCode
  const sopGame = gameForge.compileDeterministicGame({
    topicPrompt: '酸碱滴定规范实验操作流程',
    worldId: 'elementia',
    subject: '化学',
    templateId: 'sop_sim',
    artStyle: 'lab_glass',
    difficulty: 'standard',
  })
  assert.ok(sopGame.dslSpec.sopSteps.every((s) => !/^步骤[一二三四]/.test(s.label)), 'SOP labels must not spoil sequence')
  const sopHtml = gameForge.synthesizeStandaloneHtml5Game(sopGame)
  assert.ok(sopHtml.includes('"templateId":"sop_sim"') && sopHtml.includes('分步实验操作台'))
  const termGame = gameForge.compileDeterministicGame({
    topicPrompt: '教我 Python print 打印的用法',
    worldId: 'cybermatrix',
    subject: 'Python',
    templateId: 'terminal_lab',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  const termHtml = gameForge.synthesizeStandaloneHtml5Game(termGame)
  assert.ok(termHtml.includes('"templateId":"terminal_lab"') && termHtml.includes('live_runner.py'))
  const refined = gameForge.refineDeterministicGame({ ...sopGame, htmlCode: '<html>stale</html>' }, '加难')
  assert.equal(refined.htmlCode, undefined, 'Refining Engine A must invalidate stale Engine B htmlCode')
})

await runTest('Game Forge: AXIOM-GAME share code round-trip + malformed rejection', () => {
  const g = gameForge.compileDeterministicGame({
    topicPrompt: 'PCR 热循环规范操作',
    worldId: 'eden',
    subject: '生物',
    templateId: 'sop_sim',
    artStyle: 'lab_glass',
    difficulty: 'standard',
  })
  const code = gameForge.encodeGameForgeCode(g)
  assert.ok(code.startsWith('AXIOM-GAME:'))
  const decoded = gameForge.decodeGameForgeCode(code)
  assert.equal(decoded.title, g.title)
  assert.equal(decoded.templateId, 'sop_sim')
  assert.equal(decoded.dslSpec.sopSteps.length, g.dslSpec.sopSteps.length)
  assert.throws(() => gameForge.decodeGameForgeCode('NOT-A-GAME'), /AXIOM-GAME:/)
})

// 4. Multi-Subject Exam Goals & 3-Phase Prep Engine
const examGoals = await loadTsModule('utils/examGoalStore.ts')

await runTest('Exam Goals: 3-phase countdown boundaries (foundation / breakthrough / sprint / past)', () => {
  const now = Date.parse('2026-06-01T09:00:00Z')
  assert.equal(examGoals.computeExamCountdown('2026-07-05T09:00:00Z', now).phase, 'foundation')
  assert.equal(examGoals.computeExamCountdown('2026-06-15T09:00:00Z', now).phase, 'breakthrough')
  assert.equal(examGoals.computeExamCountdown('2026-06-05T09:00:00Z', now).phase, 'sprint')
  const past = examGoals.computeExamCountdown('2026-05-01T09:00:00Z', now)
  assert.equal(past.isPast, true)
  assert.equal(past.daysLeft, 0)
})

await runTest('Exam Goals: multi-subject CRUD sorting & daily check-in streak', () => {
  examGoals.clearExamGoalStore()
  examGoals.saveExamGoals([])
  examGoals.addExamGoal({
    worldId: 'elementia',
    subject: '化学',
    examName: '分析化学期末',
    examDateTime: '2027-01-20T09:00',
    targetScore: '92',
    dailyMinutes: 40,
    weakPoints: ['滴定误差'],
  })
  const afterTwo = examGoals.addExamGoal({
    worldId: 'entropy',
    subject: '物理',
    examName: '大物期中',
    examDateTime: '2026-12-28T14:00',
    targetScore: '90',
    dailyMinutes: 30,
    weakPoints: ['斜抛'],
  })
  assert.equal(afterTwo.length, 2)
  assert.equal(afterTwo[0].subject, '物理', 'Nearest exam must sort first')

  const c1 = examGoals.performDailyCheckIn()
  assert.equal(c1.checkedToday, true)
  assert.equal(c1.currentStreak, 1)
  assert.equal(c1.isNewToday, true)
  const c2 = examGoals.performDailyCheckIn()
  assert.equal(c2.isNewToday, false, 'Repeated check-in on same day must be idempotent')
  assert.equal(c2.currentStreak, 1)
})

// 5. Reminder Store & RFC 5545 .ics Calendar Export
const reminders = await loadTsModule('utils/reminderStore.ts')

await runTest('Reminders: RFC 5545 .ics export includes RRULE, VALARM (-PT15M), and escaped text', () => {
  const futureDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
  const ics = reminders.buildStudyRemindersIcsContent(
    [
      {
        id: 'g1',
        worldId: 'axiom',
        subject: '数学',
        examName: '高数期末, 含逗号;分号',
        examDateTime: `${futureDate}T09:00`,
        targetScore: '95',
        dailyMinutes: 45,
        weakPoints: ['极值', '积分'],
        createdAt: 'today',
      },
    ],
    '20:30',
  )
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'))
  assert.ok(ics.endsWith('END:VCALENDAR'))
  assert.ok(ics.includes('RRULE:FREQ=DAILY;COUNT=30'))
  assert.ok(ics.includes('BEGIN:VALARM'))
  assert.ok(ics.includes('TRIGGER:-PT15M'))
  assert.ok(ics.includes('高数期末\\, 含逗号\\;分号'), 'Must escape RFC 5545 commas and semicolons')
  assert.ok(ics.includes('[考前7天复习]'))
  assert.ok(ics.includes('[考前3天复习]'))
  assert.ok(ics.includes('[考前1天复习]'))
})

await runTest('Reminders: daily study time ticker fires once per day when due & respects check-in', () => {
  reminders.clearReminderStore()
  examGoals.clearExamGoalStore()
  reminders.saveReminderSettings({
    enabled: true,
    dailyTime: '00:00',
    ebbinghausAlerts: true,
    examAlerts: true,
    soundEnabled: false,
    readIds: [],
    lastDailyFiredDate: '',
  })
  const first = reminders.checkDueDailyStudyReminder()
  assert.ok(first && first.title.includes('00:00'), 'Should fire once when dailyTime has passed and not checked in')
  const second = reminders.checkDueDailyStudyReminder()
  assert.equal(second, null, 'Must NOT fire twice on the same local calendar day')
})

// 6. Achievement Store
const achievements = await loadTsModule('utils/achievementStore.ts')

await runTest('Achievements: >= 20 unique badges, single unlock emit, title equip & clean wipe', () => {
  achievements.clearAchievementStore()
  assert.ok(achievements.ACHIEVEMENT_CATALOG.length >= 20, `Expected >=20 badges, got ${achievements.ACHIEVEMENT_CATALOG.length}`)
  const ids = new Set(achievements.ACHIEVEMENT_CATALOG.map((a) => a.id))
  assert.equal(ids.size, achievements.ACHIEVEMENT_CATALOG.length, 'Duplicate achievement IDs found')

  const emitted = []
  const unsub = achievements.subscribeAchievementUnlocks((b) => emitted.push(b.id))
  achievements.recordAchievementEvent('chem_sop_zero_error', 1, 'set')
  achievements.recordAchievementEvent('chem_sop_zero_error', 1, 'set') // duplicate should NOT re-emit
  unsub()
  assert.deepEqual(emitted, ['chem_sop_zero_error'])

  achievements.equipAchievementTitle('chem_sop_zero_error')
  assert.equal(achievements.getEquippedTitleMeta()?.titleReward, '精准分析化学家')

  achievements.clearAchievementStore()
  assert.equal(achievements.getUnlockedAchievements().length, 0)
})

// 7. Courseware Summarizer + Real JSZip PPTX/DOCX XML structure validation
const courseware = await loadTsModule('utils/coursewareSummarizer.ts')

await runTest('Courseware: keyword extraction, Bilibili most-favorited links, and offline plain-language summary', async () => {
  const kw = courseware.extractCoursewareKeywords(
    '酸碱滴定误差.pdf',
    '酸碱滴定中滴定管必须用标准液润洗，锥形瓶严禁润洗，弯月面读数俯小仰大。',
    '化学',
  )
  assert.ok(kw.length >= 2)
  const links = courseware.buildExternalExplanationLinks('化学', kw, '酸碱滴定误差')
  assert.ok(links.some((l) => l.url.includes('search.bilibili.com') && l.url.includes('order=stow')))
  assert.ok(links.some((l) => l.url.includes('zhihu.com')))
  assert.ok(links.some((l) => l.url.includes('icourse163.org')))

  const artifact = await courseware.summarizeCourseware({
    title: '实验04_酸碱中和滴定.pptx',
    worldId: 'elementia',
    subject: '化学',
    rawText: '【第 1 页】酸碱滴定规范\n滴定管必须用标准液润洗，锥形瓶严禁用待测液润洗，否则结果偏高。',
    fileKind: 'pptx',
  })
  assert.equal(artifact.sourceEngine, 'local_engine')
  assert.ok(artifact.plainCards.length >= 1)
  assert.ok(artifact.flashcards.length >= 1)
  assert.ok(artifact.podcastScript.length > 30)
})

await runTest('Courseware JSZip: creates and parses real PPTX slide XML structure cleanly', async () => {
  const zip = new JSZip()
  zip.file(
    'ppt/slides/slide1.xml',
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>链式求导法则</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
  )
  const buf = await zip.generateAsync({ type: 'uint8array' })
  const loaded = await JSZip.loadAsync(buf)
  const xml = await loaded.files['ppt/slides/slide1.xml'].async('string')
  assert.ok(xml.includes('链式求导法则'))
})

await runTest('Courseware Formula Extractor: prefers full derivative/equation forms & never emits dangling tokens', async () => {
  // Exact regression case from sample calculus slide (both ASCII & Chinese commas)
  assert.equal(
    courseware.extractPrimaryFormula("设 y = f(u), u = g(x), 若两者均可导, 则 dy/dx = f'(u) · g'(x)"),
    "dy/dx = f'(u) · g'(x)",
  )
  assert.equal(
    courseware.extractPrimaryFormula("设 y = f(u), u = g(x)，若两者均可导，则 dy/dx = f'(u) · g'(x)。"),
    "dy/dx = f'(u) · g'(x)",
  )
  // Without derivative equation: must return clean `y = f(u)` without trailing `, u`
  assert.equal(courseware.extractPrimaryFormula('设 y = f(u), u = g(x)'), 'y = f(u)')
  // Prefers derivative/multi-term equations over trivial point assignments
  assert.equal(courseware.extractPrimaryFormula("已知 x = 2，求导得 f'(x) = 3x^2 - 4x + 1。"), "f'(x) = 3x^2 - 4x + 1")
  assert.equal(courseware.extractPrimaryFormula('利用 c1*V1 = c2*V2 计算未知浓度，其中 V1 = 10。'), 'c1*V1 = c2*V2')
  assert.equal(courseware.extractPrimaryFormula('c1*V1 = c2*V2(稀释公式)'), 'c1*V1 = c2*V2')
  // Rejects code operators, code keywords, URL query params, truncated percentages, and broken unclosed calls
  assert.equal(courseware.extractPrimaryFormula('while 循环控制 retries -= 1，禁止 if x == 0 漏判。'), undefined)
  assert.equal(courseware.extractPrimaryFormula('在 Python 中 flag = True 或 x = None 表示空值'), undefined)
  assert.equal(courseware.extractPrimaryFormula('质量分数 p = 50%'), undefined)
  assert.equal(courseware.extractPrimaryFormula('参考 https://search.bilibili.com/all?keyword=calc&order=stow 讲解'), undefined)
  assert.equal(courseware.extractPrimaryFormula('残缺括号 y = f(u + (v'), undefined)
  assert.equal(courseware.extractPrimaryFormula('残缺尾项 y = f(u) + g(x'), 'y = f(u)')
  assert.equal(courseware.extractPrimaryFormula('残缺数字乘括号 y = f(x) + 2(x + 1'), 'y = f(x)')
  // Unary minus LHS must never leak preceding Chinese characters or punctuation
  assert.equal(courseware.extractPrimaryFormula('奇函数满足 -f(x) = f(-x)。'), '-f(x) = f(-x)')
  assert.equal(courseware.extractPrimaryFormula('（1） -x = 5'), '-x = 5')
  // Long Chinese parenthetical annotations & mixed condition annotations must be stripped while keeping subscripts
  assert.equal(courseware.extractPrimaryFormula('c1*V1 = c2*V2(酸碱中和滴定稀释计算公式)'), 'c1*V1 = c2*V2')
  assert.equal(courseware.extractPrimaryFormula('y = kx + b(其中k≠0)'), 'y = kx + b')
  assert.equal(courseware.extractPrimaryFormula('c1*V1 = c2*V2(单位mol/L)'), 'c1*V1 = c2*V2')
  // Implicit multiplication, integrals, roots, absolute values, and conditional probability
  assert.equal(courseware.extractPrimaryFormula("dy/dx = f'(u) g'(x)"), "dy/dx = f'(u) g'(x)")
  assert.equal(courseware.extractPrimaryFormula("f'(x) = 2x cos(x^2)"), "f'(x) = 2x cos(x^2)")
  assert.equal(courseware.extractPrimaryFormula('爱因斯坦质能方程 E = m c^2'), 'E = m c^2')
  assert.equal(courseware.extractPrimaryFormula('积分公式 ∫ x dx = x^2/2 + C'), '∫ x dx = x^2/2 + C')
  assert.equal(courseware.extractPrimaryFormula('勾股定理 c = √(a^2 + b^2)'), 'c = √(a^2 + b^2)')
  assert.equal(courseware.extractPrimaryFormula('绝对值方程 |x| = 3'), '|x| = 3')
  assert.equal(courseware.extractPrimaryFormula('条件概率 P(A|B) = P(AB)/P(B)'), 'P(A|B) = P(AB)/P(B)')

  // End-to-end check on built-in DEMO_COURSEWARE_PRESETS
  const calcPreset = courseware.DEMO_COURSEWARE_PRESETS.find((p) => p.id === 'demo-calc-slides')
  const calcArtifact = await courseware.summarizeCourseware({
    title: calcPreset.title,
    worldId: calcPreset.worldId,
    subject: calcPreset.subject,
    rawText: calcPreset.rawText,
    fileKind: 'pptx',
  })
  assert.equal(calcArtifact.plainCards[0].formulaLatex, "dy/dx = f'(u) · g'(x)")
  assert.equal(calcArtifact.plainCards[1].formulaLatex, "f'(x0)=0")
  assert.equal(calcArtifact.plainCards[2].formulaLatex, undefined)
  // Mnemonic must not leave an unclosed parenthesis like `sin(x^2`
  assert.ok(
    !calcArtifact.plainCards[0].examMnemonic.includes('sin(x^2」'),
    `Unclosed parenthesis in examMnemonic: ${calcArtifact.plainCards[0].examMnemonic}`,
  )
  assert.ok(calcArtifact.plainCards[0].examMnemonic.includes('sin(x^2)'))

  const chemPreset = courseware.DEMO_COURSEWARE_PRESETS.find((p) => p.id === 'demo-chem-titration')
  const chemArtifact = await courseware.summarizeCourseware({
    title: chemPreset.title,
    worldId: chemPreset.worldId,
    subject: chemPreset.subject,
    rawText: chemPreset.rawText,
    fileKind: 'pdf',
  })
  assert.equal(chemArtifact.plainCards[1].formulaLatex, 'ΔV = V2 - V1')
  assert.equal(chemArtifact.plainCards[2].formulaLatex, 'c(测) = c(标)*(V2 - V1)/V(酸)')

  // O(n) linear-time non-ReDoS safety check on 10KB adversarial input
  const t0 = Date.now()
  courseware.extractPrimaryFormula('a'.repeat(5000) + '('.repeat(200) + 'a+'.repeat(200) + ' = ' + 'b'.repeat(5000))
  assert.ok(Date.now() - t0 < 200, 'Formula extractor must stay linear-time on adversarial input')
})

await runTest('Game Forge Title Truncation: strips unclosed brackets/parentheses and dangling punctuation cleanly', () => {
  const isBalancedBrackets = (str) => {
    const pairs = { '(': ')', '（': '）', '[': ']', '【': '】', '{': '}', '「': '」', '『': '』', '《': '》', '“': '”' }
    const closers = new Set(Object.values(pairs))
    const stack = []
    for (const ch of str) {
      if (pairs[ch]) stack.push(pairs[ch])
      else if (closers.has(ch)) {
        if (stack.pop() !== ch) return false
      }
    }
    return stack.length === 0
  }

  // Exact regression case from visual inspection
  const algoGame = gameForge.compileDeterministicGame({
    topicPrompt: '练习算法时间复杂度大小对比 (O(1), O(log n), O(n))',
    templateId: 'order_duel',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  assert.equal(algoGame.title, '《Python · 算法时间复杂度大小对比》')
  assert.ok(isBalancedBrackets(algoGame.title), `Unbalanced brackets in title: ${algoGame.title}`)

  // Every built-in sample prompt must yield a balanced, cleanly terminated title and objective
  for (const sample of gameForge.SAMPLE_FORGE_PROMPTS) {
    const g = gameForge.compileDeterministicGame({
      topicPrompt: sample.prompt,
      subject: sample.subject,
      worldId: sample.worldId,
      templateId: sample.templateId,
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    })
    assert.ok(isBalancedBrackets(g.title), `Unbalanced brackets in sample title: ${g.title}`)
    assert.ok(!/[，。！？、；：,.;:!?·•\-—–~|/\\+\s]》$/.test(g.title), `Dangling punctuation in sample title: ${g.title}`)
    assert.ok(isBalancedBrackets(g.dslSpec.objective), `Unbalanced brackets in objective: ${g.dslSpec.objective}`)
  }

  // Direct edge cases on truncateCleanly & deriveShortGameTopic
  assert.equal(gameForge.truncateCleanly('O(1)、O(log n)、O(n log n)', 16), 'O(1)、O(log n)')
  assert.equal(gameForge.truncateCleanly('化学滴定 (NaOH)', 16), '化学滴定 (NaOH)')
  assert.equal(gameForge.truncateCleanly('《高等数学 (链式法则进阶训练', 16), '高等数学')
  assert.equal(gameForge.truncateCleanly('(((全都是未闭合左括号', 16), '全都是未闭合左括号')
  assert.equal(gameForge.truncateCleanly('((((((((((((测试', 16), '测试')
  assert.equal(gameForge.truncateCleanly('只有右括号测试)))', 16), '只有右括号测试')
  assert.equal(gameForge.truncateCleanly('带尾部标点测试、、、：-', 16), '带尾部标点测试')
  assert.equal(gameForge.deriveShortGameTopic('   练习  '), '')
  // Interleaved/crossed brackets, mixed full/half-width brackets, dangling conjunctions
  assert.equal(gameForge.truncateCleanly('测试 (a [b) c]', 18), '测试')
  assert.ok(isBalancedBrackets(gameForge.truncateCleanly('测试 (a [b) c]', 18)))
  assert.equal(gameForge.truncateCleanly('算法（O(1))', 18), '算法')
  assert.equal(gameForge.truncateCleanly('复杂度对比 O(1) 与 O(log n)', 18), '复杂度对比 O(1)')
  assert.equal(gameForge.truncateCleanly("学习 Python f'(x) 与 g'(x) 求导", 18), "学习 Python f'(x)")
  // Generic subject/category colon prefixes, courseware book-title unwrapping, and commas inside brackets
  assert.equal(
    gameForge.compileDeterministicGame({
      topicPrompt: 'Python：算法时间复杂度大小对比',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }).title,
    '《Python · 算法时间复杂度大小对比》',
  )
  assert.equal(
    gameForge.compileDeterministicGame({
      topicPrompt: '高等数学复习：泰勒展开与洛必达法则实战训练',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }).title,
    '《数学 · 泰勒展开与洛必达法则实战训练》',
  )
  assert.equal(
    gameForge.compileDeterministicGame({
      topicPrompt: '把课件《第3讲_微积分链式法则与极值判别》的核心考点（链式法则、极值判别）做成互动闯关游戏',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }).title,
    '《数学 · 第3讲_微积分链式法则与极值判别》',
  )
  assert.equal(
    gameForge.compileDeterministicGame({
      topicPrompt: '做一款关于「函数极值，拐点判别」的闯关游戏',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }).title,
    '《数学 · 「函数极值，拐点判别」的闯关游戏》',
  )
  assert.equal(
    gameForge.compileDeterministicGame({
      topicPrompt: '请帮我做一个，微积分链式法则闯关',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }).title,
    '《数学 · 微积分链式法则闯关》',
  )
})

await runTest('UI Layout Audit: AchievementToast positioned cleanly above mobile FAB & desktop bottom-right (no modal header overlap)', () => {
  const src = fs.readFileSync(path.join(SRC_ROOT, 'components/achievements/AchievementToast.tsx'), 'utf8')
  assert.ok(!src.includes('top-14'), 'AchievementToast must not sit at top-14 over modal close buttons')
  const bottomMatch = src.match(/bottom-\[calc\((\d+)px/)
  assert.ok(bottomMatch && Number(bottomMatch[1]) >= 90, 'Mobile toast bottom offset must clear the raised 45-deg diamond FAB (>= 90px)')
  assert.ok(src.includes('md:bottom-6') && src.includes('md:right-5'), 'AchievementToast must anchor bottom-right on desktop')
  assert.ok(src.includes('pointer-events-none') && src.includes('pointer-events-auto'), 'Outer wrapper must be pointer-events-none')
})

// 8. Static Security, Sandbox, De-spoiler & Workflow Boundary Audits
await runTest('Security Audit: zero hardcoded API keys or private server IPs in frontend/src', () => {
  const walk = (dir) => {
    const out = []
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name)
      if (ent.isDirectory()) out.push(...walk(full))
      else if (/\.(ts|tsx)$/.test(ent.name)) out.push(full)
    }
    return out
  }
  const files = walk(SRC_ROOT)
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8')
    assert.ok(!/sk-[A-Za-z0-9]{20,}/.test(content), `Potential hardcoded API key in ${f}`)
    assert.ok(!/https?:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(content), `Hardcoded private IP in ${f}`)
  }
})

await runTest('Security Audit: GameForge HTML5 iframe strictly sandbox="allow-scripts" with NO allow-same-origin', () => {
  const src = fs.readFileSync(path.join(SRC_ROOT, 'components/gameforge/GameForgeModal.tsx'), 'utf8')
  assert.ok(src.includes('sandbox="allow-scripts"'), 'GameForge iframe must use sandbox="allow-scripts"')
  assert.ok(!src.includes('allow-same-origin'), 'GameForge iframe MUST NOT include allow-same-origin')
  assert.ok(src.includes('sandboxIframeRef.current.contentWindow'), 'postMessage listener must verify iframe ev.source')
  const teaSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/TeaHouseView.tsx'), 'utf8')
  assert.ok(!teaSrc.includes('}, [localVideoUrls])'), 'TeaHouse must NOT revoke blob URLs inside [localVideoUrls] effect')
})

await runTest('De-spoiler Audit: removed direct spoilers in History, English, Geography & fake diagonal math in Architecture', () => {
  const hist = fs.readFileSync(path.join(SRC_ROOT, 'components/minigames/HistoryArchiveGame.tsx'), 'utf8')
  assert.ok(!hist.includes('⚠ 年代矛盾（点击标记）'), 'History UV lens spoiler still present!')
  const eng = fs.readFileSync(path.join(SRC_ROOT, 'components/minigames/EnglishLighthouseGame.tsx'), 'utf8')
  assert.ok(!eng.includes('(穿过 + 运载 + 名词后缀)'), 'English morpheme spoiler still present!')
  const geo = fs.readFileSync(path.join(SRC_ROOT, 'components/minigames/GeographyContourGame.tsx'), 'utf8')
  const geoJsx = geo.slice(geo.indexOf('return ('))
  assert.ok(!geo.includes("fillText('960m 陡崖'"), 'Geography contour canvas spoiler still present!')
  assert.ok(!geo.includes("fillText('210m 积水河槽'"), 'Geography valley canvas spoiler still present!')
  assert.ok(!geoJsx.includes('降温减湿'), 'Geography ocean current JSX button spoiler still present!')
  assert.ok(!geoJsx.includes('增温增湿'), 'Geography ocean current JSX button spoiler still present!')
  const ark = fs.readFileSync(path.join(SRC_ROOT, 'components/minigames/ArchitectureTrussGame.tsx'), 'utf8')
  assert.ok(!ark.includes('(m.a + m.b) % 2 === 0'), 'Fake diagonal parity coloring still present in ArchitectureTrussGame!')
  const phys = fs.readFileSync(path.join(SRC_ROOT, 'components/minigames/PhysicsProjectileGame.tsx'), 'utf8')
  assert.ok(!phys.includes('setHudEnergy('), 'Per-frame setHudEnergy() call still present in PhysicsProjectileGame!')
})

await runTest('Req 8 Audit: build-apk.yml pauses on.push and retains workflow_dispatch', () => {
  const yml = fs.readFileSync(path.resolve(FRONTEND_ROOT, '..', '.github/workflows/build-apk.yml'), 'utf8')
  assert.ok(yml.includes('workflow_dispatch:'))
  assert.ok(!/^\s*push:\s*$/m.test(yml), 'Uncommented push trigger must be paused in build-apk.yml')
})

const qa = await loadTsModule('utils/courseQaEngine.ts')
const v5 = await loadTsModule('utils/v5LearningStore.ts')

await runTest('Integration: archived courseware summary is immediately retrievable by courseQaEngine & wiped by clearLocalLearningCaches', async () => {
  v5.clearLocalLearningCaches()
  await courseware.summarizeCourseware({
    title: '量子谐振子能级简并总结.pptx',
    worldId: 'entropy',
    subject: '物理',
    rawText: '【第 1 页】量子谐振子零点能\n量子谐振子基态能量为 1/2 hbar omega，绝不为零，由不确定性原理决定。',
    fileKind: 'pptx',
  })
  const ans = qa.queryCourseKnowledge('量子谐振子零点能为什么不为零')
  assert.equal(ans.matched, true, 'Courseware summary must be immediately indexed in courseQaEngine')
  assert.ok(ans.citations.some((c) => c.kind === 'note'))

  // Now verify clearLocalLearningCaches wipes ALL new v6 stores cleanly!
  achievements.recordAchievementEvent('courseware_summarized', 1)
  examGoals.performDailyCheckIn()
  gameForge.saveForgedGame(
    gameForge.compileDeterministicGame({
      topicPrompt: '测试清理',
      templateId: 'order_duel',
      artStyle: 'cyber_neon',
      difficulty: 'standard',
    }),
  )
  v5.clearLocalLearningCaches()
  assert.equal(v5.loadArchivedNotes().length, 0)
  assert.equal(achievements.getUnlockedAchievements().length, 0)
  assert.equal(gameForge.loadForgedGames().length, 0)
  assert.equal(examGoals.getCheckInSummary().totalDays, 0)
})

// Clean up tmp dir
fs.rmSync(TMP_DIR, { recursive: true, force: true })

console.log(`\n=== Result: ${passed} passed, ${failed} failed ===\n`)
if (failed > 0) process.exit(1)
