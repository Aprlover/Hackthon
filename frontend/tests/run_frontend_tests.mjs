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

  // Silent sync persists historical metrics without emitting disruptive onboarding toasts
  const silentEmitted = []
  const unsubSilent = achievements.subscribeAchievementUnlocks((b) => silentEmitted.push(b.id))
  const silentUnlocked = achievements.syncComputedAchievements(
    {
      solvedProblems: 12,
      repairedMathActs: 2,
      clearedMistakes: 3,
      clearedCrossWorlds: 0,
      physicsLabCount: 0,
      continentUnified: false,
      examGoalCount: 0,
      checkInStreak: 0,
      forgedGameCount: 0,
      bookmarkedPostsCount: 0,
    },
    { silent: true },
  )
  unsubSilent()
  assert.ok(silentUnlocked.length >= 2, 'Silent sync should still unlock qualifying historical badges')
  assert.deepEqual(silentEmitted, [], 'Silent sync must NOT emit unlock toast events during onboarding/reset')
  assert.ok(achievements.getUnlockedAchievements().length >= 2, 'Silent sync badges must persist in achievement store')
  achievements.clearAchievementStore()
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

await runTest('APK release requires explicit frontend publish marker or manual dispatch', () => {
  const yml = fs.readFileSync(path.resolve(FRONTEND_ROOT, '..', '.github/workflows/build-apk.yml'), 'utf8')
  assert.ok(yml.includes('workflow_dispatch:'))
  assert.ok(yml.includes('branches: [feat/frontend]'))
  assert.ok(yml.includes("if: github.event_name == 'workflow_dispatch' || contains(github.event.head_commit.message, '[publish-apk]')"))
  assert.ok(yml.includes("https://47.242.224.16"))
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

// 9. Unified Abyssal Celestial Obsidian Theme, Anime.js Modals, TeaHouse Cover Capture & 9-Continent Backdrops
const themeMod = await loadTsModule('utils/theme.ts')
const coverMod = await loadTsModule('utils/coverCapture.ts')
const domainsMod = await loadTsModule('data/axiomverseDomains.ts')

await runTest('Unified Theme: defaults to light mode across all 4 tabs & respects explicit dark override', () => {
  localStorage.clear()
  assert.equal(themeMod.readStoredTheme(), 'light', 'Default theme MUST be light')
  localStorage.setItem('axiom_theme_v3', 'dark')
  assert.equal(themeMod.readStoredTheme(), 'dark', 'Explicit dark preference must be respected')
  localStorage.clear()

  const html = fs.readFileSync(path.join(FRONTEND_ROOT, 'index.html'), 'utf8')
  assert.ok(html.includes('data-theme="light"'), 'index.html must boot in light theme')
  assert.ok(html.includes('#f4f1ea'), 'index.html theme-color must match light parchment canvas')
})

await runTest('Continent Backdrops: all 9 disciplines map to real existing image assets on disk + safe fallback', () => {
  const publicRoot = path.join(FRONTEND_ROOT, 'public')
  for (const d of domainsMod.AXIOMVERSE_DOMAINS) {
    const url = coverMod.getDomainBackdropUrl(d.worldId)
    assert.ok(url.startsWith('/assets/'), `Invalid backdrop path for ${d.worldId}: ${url}`)
    const diskPath = path.join(publicRoot, url.replace(/^\//, ''))
    assert.ok(fs.existsSync(diskPath), `Missing continent backdrop image on disk for ${d.worldId}: ${diskPath}`)
  }
  assert.equal(coverMod.getDomainBackdropUrl('nonexistent_world'), coverMod.DOMAIN_BACKDROP_URLS.axiom)
})

await runTest('Cover Capture Guards: rejects unready <video> cleanly & returns null on empty canvas', () => {
  assert.throws(
    () => coverMod.captureVideoElementFrame({ readyState: 1, videoWidth: 0, videoHeight: 0 }),
    /视频画面尚未加载就绪/,
  )
  assert.equal(coverMod.captureCanvasElementCover(null), null)
  assert.equal(coverMod.captureCanvasElementCover({ width: 0, height: 0 }), null)
})

await runTest('TeaHouse Covers: seed videos ship with existing covers & user coverDataUrl persists cleanly', () => {
  teahouse.clearTeaHouseUserCache()
  const seeds = teahouse.loadTeaHousePosts()
  const seedVideos = seeds.filter((p) => p.category === 'video')
  assert.ok(seedVideos.length >= 3, 'Expected curated seed video posts')
  const publicRoot = path.join(FRONTEND_ROOT, 'public')
  for (const v of seedVideos) {
    assert.ok(v.coverDataUrl, `Seed video ${v.id} must have a coverDataUrl`)
    if (v.coverDataUrl.startsWith('/assets/')) {
      assert.ok(fs.existsSync(path.join(publicRoot, v.coverDataUrl.replace(/^\//, ''))), `Missing seed cover ${v.coverDataUrl}`)
    }
  }

  const customPost = {
    id: 'cover-test-1',
    author: '测试创作者',
    worldId: 'cybermatrix',
    topic: 'general',
    category: 'game',
    title: 'Python 终端实操封面测试',
    content: '验证自制游戏标题与截取封面持久保存。',
    coverDataUrl: 'data:image/jpeg;base64,TESTCOVER123',
    likes: 500,
    bookmarks: 500,
    createdAt: '刚刚',
    isMine: true,
  }
  teahouse.saveTeaHousePosts([customPost, ...seeds])
  const reloaded = teahouse.loadTeaHousePosts()
  assert.equal(reloaded[0].id, 'cover-test-1')
  assert.equal(reloaded[0].coverDataUrl, 'data:image/jpeg;base64,TESTCOVER123')
  teahouse.clearTeaHouseUserCache()
})

await runTest('Anime.js & Feature Wiring Audit: Anime.js modals, TeaHouse video/game frame capture, Continent homework & Prologue invite', () => {
  const animeSrc = fs.readFileSync(path.join(SRC_ROOT, 'utils/animeMotion.ts'), 'utf8')
  assert.ok(animeSrc.includes("from 'animejs'"), 'animeMotion.ts must import from animejs')
  assert.ok(animeSrc.includes('spring(') && animeSrc.includes('stagger(') && animeSrc.includes('svg.createDrawable'))

  const detailSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/DomainModals.tsx'), 'utf8')
  assert.ok(detailSrc.includes('AnimatedModal') && detailSrc.includes('data-anime-draw') && detailSrc.includes('data-anime-crest') && detailSrc.includes('data-anime-stagger'))

  const hwSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/HomeworkUploadModal.tsx'), 'utf8')
  assert.ok(hwSrc.includes('getDomainBackdropUrl') && hwSrc.includes('AnimatedModal') && hwSrc.includes('formula-stage'))

  const battleSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/BattleArenaView.tsx'), 'utf8')
  assert.ok(battleSrc.includes('getDomainBackdropUrl') && battleSrc.includes('animateProblemCardTransition') && battleSrc.includes('formula-stage'))

  const teaSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/TeaHouseView.tsx'), 'utf8')
  assert.ok(teaSrc.includes('captureVideoElementFrame') && teaSrc.includes('compressCoverImageFile') && teaSrc.includes('CanvasDslPlayer'))

  const wmSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/WorldMapView.tsx'), 'utf8')
  assert.ok(wmSrc.includes('PrologueInvitationModal') && wmSrc.includes('animateTabEntrance'))
})

await runTest('Regression Guards: Modal Stack LIFO Escape, SVG Dash Preservation, Canvas Redraw, No Pure-White Modals, WCAG Contrast', () => {
  const modalSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/AnimatedModal.tsx'), 'utf8')
  assert.ok(modalSrc.includes('escapeStack') && modalSrc.includes('cancelCloseRef'), 'AnimatedModal must guard nested Escape & unmount close races')

  const animeSrc = fs.readFileSync(path.join(SRC_ROOT, 'utils/animeMotion.ts'), 'utf8')
  assert.ok(animeSrc.includes('dashedEls') && animeSrc.includes("getAttribute('stroke-dasharray')"), 'animeMotion must preserve dashed SVG strokes')

  for (const modalFile of ['QrProjectionModal.tsx', 'MicroTextbookModal.tsx', 'CrossSubjectLabModal.tsx', 'MotionCalculusLabModal.tsx']) {
    const src = fs.readFileSync(path.join(SRC_ROOT, 'components', modalFile), 'utf8')
    assert.ok(src.includes('AnimatedModal'), `${modalFile} must use AnimatedModal`)
  }
  const qrSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/QrProjectionModal.tsx'), 'utf8')
  assert.ok(!qrSrc.includes('rounded-2xl bg-white text-slate-900'), 'QrProjectionModal shell must use Celestial Obsidian, not pure white')

  const hwSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/HomeworkUploadModal.tsx'), 'utf8')
  assert.ok(hwSrc.includes('[imgSrc, redrawNonce, step]'), 'HomeworkUploadModal canvas useEffect must include step so 返回重拍 redraws photo')
  assert.ok(!hwSrc.includes('capture="environment"'), 'HomeworkUploadModal file input must allow both camera and gallery selection')
  assert.ok(hwSrc.includes('[1, 2, 3, 4, 5].map'), 'HomeworkUploadModal must render 5 difficulty stars')

  const battleSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/BattleArenaView.tsx'), 'utf8')
  assert.ok(!battleSrc.includes("transform: 'rotate(45deg) scale(1.22)'"), 'BattleArenaView active stepper must not double-rotate 45deg + 45deg = 90deg')

  const dslSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/gameforge/CanvasDslPlayer.tsx'), 'utf8')
  assert.ok(dslSrc.includes('onCaptureReady(null)'), 'CanvasDslPlayer must clear capture callback on unmount')

  for (const file of ['StudyPlanView.tsx', 'TeacherDashboardModal.tsx', 'WorldMapView.tsx']) {
    const src = fs.readFileSync(path.join(SRC_ROOT, 'components', file), 'utf8')
    assert.ok(!src.includes("background: 'var(--accent)', color: '#ffffff'"), `${file} must use var(--accent-fg) instead of low-contrast white on cyan`)
  }
})

await runTest('Cover Capture & Poster Safe-Zone: full-HUD contain framing + zero canvas text in bottom HTML overlay zone', () => {
  // 1) Pure geometric math checks across 16:10, 4:3, 16:9, and narrow mobile canvases
  for (const [sw, sh] of [
    [640, 400], // 16:10 CanvasDslPlayer
    [400, 300], // 4:3 taller canvas
    [320, 200], // narrow mobile 16:10
    [640, 360], // native 16:9
  ]) {
    const r = coverMod.computeContainFrameRect(sw, sh, 640, 360, 4)
    assert.ok(r.dx >= 4 && r.dx + r.dw <= 636, `Horizontal bounds violated for ${sw}x${sh}: ${JSON.stringify(r)}`)
    assert.ok(r.dy >= 4 && r.dy + r.dh <= 356, `Vertical bounds violated for ${sw}x${sh}: ${JSON.stringify(r)}`)
    const srcRatio = sw / sh
    const dstRatio = r.dw / r.dh
    assert.ok(Math.abs(srcRatio - dstRatio) < 0.02, `Aspect distortion for ${sw}x${sh}: ${srcRatio} vs ${dstRatio}`)
  }

  // 2) Instrument mock 2D canvas to execute synthesizeGameCoverCanvas, synthesizeVideoCardCover & captureCanvasElementCover
  const prevDocument = globalThis.document
  const recordedFillTexts = []
  const recordedDrawImages = []
  const makeMockCtx = () => {
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      save: () => {},
      restore: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      roundRect: () => {},
      fill: () => {},
      stroke: () => {},
      setLineDash: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      measureText: (txt) => {
        const s = String(txt)
        const fontSizeMatch = String(ctx.font).match(/(\d+(?:\.\d+)?)px/)
        const px = fontSizeMatch ? Number(fontSizeMatch[1]) : 12
        let w = 0
        for (const ch of Array.from(s)) {
          w += /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(ch) ? px : px * 0.58
        }
        return { width: w }
      },
      fillText: (text, x, y) => {
        const w = ctx.measureText(text).width
        const left = ctx.textAlign === 'center' ? x - w / 2 : x
        recordedFillTexts.push({ text: String(text), x: left, right: left + w, y })
      },
      drawImage: (...args) => recordedDrawImages.push(args),
    }
    return ctx
  }
  globalThis.document = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas')
      return {
        width: 0,
        height: 0,
        getContext: () => makeMockCtx(),
        toDataURL: () => 'data:image/jpeg;base64,MOCKCOVER',
      }
    },
  }

  try {
    // Live game canvas capture (16:10 -> 16:9) MUST draw full uncropped 0..400 height
    const mockGameCanvas = { width: 640, height: 400 }
    const shot = coverMod.captureCanvasElementCover(mockGameCanvas, 640, 360)
    assert.equal(shot, 'data:image/jpeg;base64,MOCKCOVER')
    const fullHudDraw = recordedDrawImages.find(
      (args) => args[0] === mockGameCanvas && args[1] === 0 && args[2] === 0 && args[3] === 640 && args[4] === 400,
    )
    assert.ok(fullHudDraw, 'captureCanvasElementCover must draw full uncropped 0..400 height so top HUD is never cropped')

    const centerBox = coverMod.POSTER_CENTER_BUTTON_SAFE_BOX
    const assertClearOfSafeZones = (label, calls) => {
      for (const call of calls) {
        assert.ok(
          call.y < coverMod.POSTER_BOTTOM_SAFE_ZONE_Y,
          `${label} drew text "${call.text}" at y=${call.y} inside bottom safe zone >= ${coverMod.POSTER_BOTTOM_SAFE_ZONE_Y}`,
        )
        const hitsCenterX = call.right > centerBox.xMin && call.x < centerBox.xMax
        const hitsCenterY = call.y > centerBox.yMin && call.y - 16 < centerBox.yMax
        assert.ok(
          !(hitsCenterX && hitsCenterY),
          `${label} drew text "${call.text}" (${Math.round(call.x)}..${Math.round(call.right)}, y=${call.y}) inside center Play-button safe box ${JSON.stringify(centerBox)}`,
        )
      }
    }

    // Synthesized game posters across all 3 schematic branches MUST keep clear of BOTH bottom overlay & center launch button
    for (const templateId of ['terminal_lab', 'param_balance', 'order_duel']) {
      recordedFillTexts.length = 0
      const sample = gameForge.compileDeterministicGame({
        topicPrompt: 'Python print() 打印格式实战长标题测试',
        worldId: 'cybermatrix',
        subject: 'Python',
        templateId,
        artStyle: 'cyber_neon',
        difficulty: 'standard',
      })
      const out = coverMod.synthesizeGameCoverCanvas(sample)
      assert.equal(out, 'data:image/jpeg;base64,MOCKCOVER')
      assert.ok(recordedFillTexts.length > 0)
      assertClearOfSafeZones(`Game cover (${templateId})`, recordedFillTexts)
      for (const call of recordedFillTexts) {
        assert.ok(!call.text.includes('弈理茶馆可玩作品'), 'Legacy colliding bottom footer text must be removed')
      }
    }

    // Synthesized video poster with long title + long subtitle MUST keep clear of BOTH bottom overlay & center Play button
    recordedFillTexts.length = 0
    const vidOut = coverMod.synthesizeVideoCardCover({
      title: '微积分链式求导与隐函数求导核心防漏乘精讲视频教程',
      worldId: 'axiom',
      videoBvid: 'BV1qW411N7FU',
      subtitle: '这是用来测试多行副标题绝对不会延伸到下方 HTML 封面预览标题遮罩层或中间播放按钮的边界测试文案',
    })
    assert.equal(vidOut, 'data:image/jpeg;base64,MOCKCOVER')
    assert.ok(recordedFillTexts.length > 0)
    assertClearOfSafeZones('Video cover', recordedFillTexts)
    for (const call of recordedFillTexts) {
      assert.ok(!call.text.includes('高分精讲视频封面'), 'Legacy colliding bottom footer text must be removed')
    }
  } finally {
    if (prevDocument === undefined) delete globalThis.document
    else globalThis.document = prevDocument
  }
})

await runTest('Round 2 Visual & UX Regression Guards: TeaHouse Toast/Tabs, Battle Backdrop, Onboarding Toast Defer & Mobile CTAs', () => {
  const teaSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/TeaHouseView.tsx'), 'utf8')
  assert.ok(!teaSrc.includes('fixed top-16 left-1/2'), 'TeaHouse toast must not sit at top-16 over Publish modal header')
  assert.ok(!teaSrc.includes('aspect-[16/9] max-h-[230px]'), 'TeaHouse media cards must keep true uncropped 16:9 aspect ratio on desktop')
  assert.ok(teaSrc.includes('createPortal(toastPortalNode, document.body)'), 'TeaHouse toast should portal cleanly to document.body')
  assert.ok(teaSrc.includes('if (composeCategory === c.id) return') && teaSrc.includes("setContent('')"), 'Switching compose category tabs must clear stale content')
  const placeholderMatch = teaSrc.match(/placeholder="(选填：授权 MP4[^"]+)"/)
  assert.ok(placeholderMatch && placeholderMatch[1].length <= 28, `Video URL placeholder too long for mobile: ${placeholderMatch?.[1]}`)
  assert.ok(!teaSrc.includes('<TeaVideoPlayer'), 'TeaHouseView must not embed black-screen third-party TeaVideoPlayer iframe')

  const battleSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/BattleArenaView.tsx'), 'utf8')
  assert.ok(!battleSrc.includes('opacity-20 scale-105 blur-[3px]'), 'BattleArenaView backdrop must remain visibly legible, not crushed by opacity-20 + blur')
  assert.ok(!battleSrc.includes('rgba(4, 8, 15, 0.96)'), 'BattleArenaView vignette must not crush continent scenery to 96% opaque black')

  const toastSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/achievements/AchievementToast.tsx'), 'utf8')
  assert.ok(toastSrc.includes('suppressed = false') && toastSrc.includes('if (suppressed || !active) return null'), 'AchievementToast must support defer/suppress during onboarding')

  const wmSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/WorldMapView.tsx'), 'utf8')
  assert.ok(wmSrc.includes('<AchievementToast suppressed={suppressAchievementToast} />'), 'WorldMapView must suppress AchievementToast during onboarding/prologue')
  assert.ok(wmSrc.includes('!subjectPrefs.hasCompletedOnboarding') && wmSrc.includes('showPrologueInvite'), 'suppressAchievementToast must cover SubjectSelection & PrologueInvitation')
  assert.ok(wmSrc.includes('sm:hidden">继续学习 · 数学 →'), 'Atlas mobile Axiom CTA must stay concise without mid-title ellipsis')
  assert.ok(wmSrc.includes('sm:hidden">开启{activeDomain.subject}实证挑战 →'), 'Atlas mobile discipline CTA must stay concise without mid-title ellipsis')

  const proSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/PrologueInvitationModal.tsx'), 'utf8')
  assert.ok(!proSrc.includes('跳过序章，直接踏入万象裂陆（可随时在右上角「剧情」观看）'), 'Prologue secondary button must not wrap an orphan character on 390px mobile')
  assert.ok(proSrc.includes('暂不观看，直接踏入万象裂陆') && proSrc.includes('whitespace-nowrap'), 'Prologue secondary CTA must be single-line concise with clean hint below')
})

await runTest('Round 2 Review Hardening: Light-Mode .force-dark .formula-stage, Achievement Reset Flush, WebM Duration Guard & Title Dedup', () => {
  // 1) Light-mode .force-dark .formula-stage contrast protection
  const cssSrc = fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8')
  assert.ok(
    cssSrc.includes('html.theme-light .force-dark .formula-stage'),
    'index.css must keep .formula-stage dark inside .force-dark views even when Light Mode is active',
  )

  // 2) Achievement reset listener flushes queued toasts on clearAchievementStore()
  let resetCalls = 0
  const unsubReset = achievements.subscribeAchievementReset(() => {
    resetCalls++
  })
  achievements.clearAchievementStore()
  unsubReset()
  assert.equal(resetCalls, 1, 'clearAchievementStore() must notify reset listeners to flush pending toasts')

  // 3) GameForge sample prompt deduplicates redundant leading subject ("Python · print() 打印的用法", not "Python · Python 中 print() 打")
  const compiledSample = gameForge.compileDeterministicGame({
    topicPrompt: gameForge.SAMPLE_FORGE_PROMPTS[0].prompt,
    worldId: 'cybermatrix',
    subject: 'Python',
    templateId: 'terminal_lab',
    artStyle: 'cyber_neon',
    difficulty: 'standard',
  })
  assert.equal(compiledSample.title, '《Python · print() 打印的用法》')

  // 4) TeaHouse modal-aware toast, single search clear button, non-finite WebM duration guard & auto-cover cleanup
  const teaSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/TeaHouseView.tsx'), 'utf8')
  assert.ok(teaSrc.includes('hasOpenModal') && teaSrc.includes('bottom-[calc(86px_+_env(safe-area-inset-bottom,0px))]'), 'TeaHouse mobile feed toast must sit above bottom nav instead of overlapping top app header')
  assert.ok(!teaSrc.includes('type="search"'), 'TeaHouse search input must not trigger duplicate native webkit clear X')
  assert.ok(teaSrc.includes('Number.isFinite(v.duration)') && teaSrc.includes('onDurationChange'), 'TeaHouse local video preview must guard non-finite WebM duration')
  assert.ok(teaSrc.includes("if (prevOrigin === 'auto')"), 'Removing local video must clear stale auto-captured thumbnail')

  // 5) WorldMapView initial hydration silent sync, map navigation on onSkipToMap, and Profile toast visibility across tabs
  const wmSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/WorldMapView.tsx'), 'utf8')
  assert.ok(wmSrc.includes('hasHydratedAchievementsRef'), 'WorldMapView must silently hydrate initial backend achievements without spamming toasts')
  assert.ok(wmSrc.includes('onSkipToMap={() => {') && wmSrc.includes("setActiveTab('map')"), 'Skipping prologue after cache reset must navigate back to the Shattered Continent map')
  assert.ok(wmSrc.includes('aria-label="关闭档案提示"'), 'Profile toast must render at top of Profile view so Overview export feedback is visible')

  // 6) CrossSubjectLabModal dark-mode accessible purple contrast
  const crossSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/CrossSubjectLabModal.tsx'), 'utf8')
  assert.ok(crossSrc.includes('#c084fc') && crossSrc.includes('useAppTheme'), 'CrossSubjectLabModal must use bright #c084fc accent text in dark mode for WCAG legibility')
})

await runTest('Cinema captions follow both audio tracks, including silent cuts and speaker changes', async () => {
  const { captionAt, filmCues } = await loadTsModule('data/cinemaCaptions.ts')
  for (const [film, cues] of Object.entries(filmCues)) {
    let last = 0
    for (const [start, end, speaker, line, english] of cues) {
      assert.ok(start >= last && start < end && speaker && line && english)
      assert.equal(captionAt(film, start)[3], line)
      assert.notEqual(captionAt(film, end)?.[3], line)
      last = end
    }
    assert.ok(last <= (film === 'prologue' ? 25.042 : 30.042))
  }
  assert.equal(captionAt('prologue', 4)[3], '把原本完整的大陆撕成九块，')
  assert.equal(captionAt('finale', 7)[2], '岑舟')
  assert.equal(captionAt('finale', 12)[2], '汐')
  assert.equal(captionAt('finale', 19), undefined)
  assert.equal(captionAt('finale', 29.5)[3], '正等我们落笔。')
})

await runTest('Game Forge v6 contract: DSL and HTML5 requests, validation and unavailable backend', async () => {
  const input = {
    topicPrompt: '教我 Python 中 print() 打印的用法',
    templateId: 'terminal_lab', artStyle: 'cyber_neon', difficulty: 'standard',
  }
  const builtin = gameForge.compileDeterministicGame(input)
  const original = globalThis.fetch
  const requests = []
  try {
    globalThis.fetch = async (url, init) => {
      const payload = JSON.parse(init.body)
      requests.push([url, init.method, payload.outputFormat, payload.subject])
      const response = payload.outputFormat === 'dsl_json'
        ? { dslSpec: builtin.dslSpec }
        : { htmlCode: '<html><canvas></canvas></html>' }
      return Response.json(response)
    }
    const a = await gameForge.compileGameWithAi(input)
    assert.equal(a.dslSource, 'backend_ai')
    assert.equal(a.dslSpec.terminalTasks.length, 4)
    const b = await gameForge.generateHtml5GameVariant(a)
    assert.equal(b.htmlSource, 'backend_ai')
    assert.match(b.htmlCode, /AXIOM_GAME_ERROR/)
    assert.deepEqual(requests, ['dsl_json','html5'].map(f => ['/api/ai/generate-game','POST',f,'Python']))
    globalThis.fetch = async () => new Response('Method Not Allowed', {status:405})
    const fallback = await gameForge.compileGameWithAi(input)
    assert.equal(fallback.dslSource, 'builtin_pack')
    assert.equal((await gameForge.generateHtml5GameVariant(fallback)).htmlSource, 'local_synth')
    const unmatched = await gameForge.compileGameWithAi({...input, topicPrompt:'教我弹吉他七和弦即兴伴奏', templateId:'order_duel'})
    assert.equal(unmatched.isOfflineUnmatched, true)
    assert.equal((await gameForge.generateHtml5GameVariant(unmatched)).htmlCode, undefined)
  } finally {
    globalThis.fetch = original
  }
})

await runTest('Terminal tasks cannot hide the correct choice or treat string false as true', () => {
  const task = {
    missionTitle:'空格', codeTemplate:'print(____)', expectedOutput:'  a',
    options:[{code:'1', actualOutput:'x', isCorrect:false}, {code:'2', actualOutput:'  a', isCorrect:true}],
  }
  const validate = (t) => gameForge.validateAiDslSpec({objective:'空格',terminalTasks:[t,t]}, 'terminal_lab',1)
  assert.equal(validate(task).terminalTasks[0].expectedOutput,'  a')
  assert.equal(validate({...task,codeTemplate:'print()'}), null)
  assert.equal(validate({...task,options:[...task.options.map(o=>({...o,isCorrect:'false'}))]}), null)
  assert.equal(validate({...task,options:[...Array(3).fill(task.options[0]),task.options[1]]}),null)
})

const backNav = await loadTsModule('utils/backNavigation.ts')

await runTest('Real-Device Polish Audit (6 Fixes): static print() caret, GameForge rework, atlas HUD safe-top, background updater, LIFO back stack, no Galgame labels, cutscene anti-freeze & 3D book-flip', () => {
  // 1a. Terminal caret drawn as fixed overlay (no inline blink char shifting ')')
  const dslPlayer = fs.readFileSync(path.join(SRC_ROOT, 'components/gameforge/CanvasDslPlayer.tsx'), 'utf8')
  assert.ok(!dslPlayer.includes("`____${blink}`"), 'terminal_lab must NOT concatenate blinking glyph inline inside code string')
  assert.ok(dslPlayer.includes('ctx.fillRect(caretX'), 'terminal_lab must draw fixed-position caret overlay so closing ) never jumps')

  // 1b. GameForge unsatisfied rework controls
  const forgeModal = fs.readFileSync(path.join(SRC_ROOT, 'components/gameforge/GameForgeModal.tsx'), 'utf8')
  assert.ok(forgeModal.includes('不满意？换种玩法重做'), 'GameForge Step 3 must expose 1-tap rework control')
  assert.ok(forgeModal.includes('handleAddCustomTerminalTask'), 'GameForge must support manually adding terminal_lab tasks too')

  // 2. Atlas top-left/top-right HUD clears mobile safe-top header
  const atlasSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/ShatteredContinentMap.tsx'), 'utf8')
  const cssSrc = fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8')
  assert.ok(!atlasSrc.includes('top-[54px]'), 'ShatteredContinentMap must NOT hardcode top-[54px] behind safe-top mobile header')
  assert.ok(atlasSrc.includes('atlas-top-hud-bleed') && cssSrc.includes('.atlas-top-hud-bleed'), 'Atlas top HUD must use safe-top-aware offset')

  // 3. AppUpdateBanner allows background minimize & closing while downloading
  const updSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/AppUpdateBanner.tsx'), 'utf8')
  assert.ok(updSrc.includes('handleMinimizeToBackground') && updSrc.includes('后台下载'), 'AppUpdateBanner must allow minimizing download to background')
  assert.ok(!updSrc.includes('if (downloading) return'), 'AppUpdateBanner close handler must NOT block dismissing while downloading')

  // 4a. LIFO Back-Navigation stack & Android MainActivity bridge
  const calls = []
  const off1 = backNav.registerBackHandler(() => { calls.push('tab'); return true })
  const off2 = backNav.registerBackHandler(() => { calls.push('modal'); return true })
  assert.equal(backNav.dispatchBackAction(), 'handled')
  assert.deepEqual(calls, ['modal'])
  off2()
  assert.equal(backNav.dispatchBackAction(), 'handled')
  assert.deepEqual(calls, ['modal', 'tab'])
  off1()
  // At root: 1st swipe warns & stays in app, 2nd swipe exits
  let hint = ''
  const offHint = backNav.subscribeRootBackHint((m) => { hint = m })
  assert.equal(backNav.dispatchBackAction(), 'handled')
  assert.ok(hint.includes('再滑一次'))
  assert.equal(backNav.dispatchBackAction(), 'exit')
  offHint()
  const mainAct = fs.readFileSync(
    path.join(FRONTEND_ROOT, 'android/app/src/main/java/com/axiom/calculusgambit/MainActivity.java'),
    'utf8',
  )
  assert.ok(mainAct.includes('OnBackPressedCallback') && mainAct.includes('__axiomHandleBack'), 'MainActivity must route Android back gesture to __axiomHandleBack')

  // 4b. Zero user-facing "Galgame" labels in story catalog, theater modal, or map header
  const vnData = fs.readFileSync(path.join(SRC_ROOT, 'data/visualNovelScripts.ts'), 'utf8')
  const theaterSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/StoryTheaterModal.tsx'), 'utf8')
  const mapSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/WorldMapView.tsx'), 'utf8')
  assert.ok(!vnData.includes("'Galgame 剧情'"), 'visualNovelScripts formatTag must not show Galgame')
  assert.ok(!/galgame/i.test(theaterSrc), 'StoryTheaterModal must not contain user-facing Galgame text')
  assert.ok(!mapSrc.includes('Galgame 对话'), 'WorldMapView tooltip must not contain Galgame text')

  // 5. Battle entry cutscene anti-freeze: opaque root, failsafe fadeOverlayIn, deferred 3D board during intro cutscene
  const battleSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/BattleArenaView.tsx'), 'utf8')
  const animeSrc = fs.readFileSync(path.join(SRC_ROOT, 'utils/animeMotion.ts'), 'utf8')
  assert.ok(battleSrc.includes('showIntroCutscene && introScript ?'), 'BattleArenaView must defer AxiomBoard3D WebGL mount until opening cutscene finishes')
  assert.ok(animeSrc.includes('const failsafe = window.setTimeout') && animeSrc.includes("element.style.opacity = ''"), 'fadeOverlayIn must include failsafe opacity cleanup')

  // 6. Cold-start 3D hardcover codex reveal (plays once per app launch, never permanently blocked by localStorage)
  assert.ok(atlasSrc.includes('codex-book-cover') && atlasSrc.includes('_codexIntroPlayed') && atlasSrc.includes('setShowIntro(false), 1900') && fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8').includes('rotateY(-132deg)') && atlasSrc.includes('createPortal(introNode'), 'Book intro must render full 3D hardcover page flip in portal')
})

await runTest('Fast APK Updater (Plan A): prioritizes self-hosted & domestic mirrors before GitHub direct, 64KB buffer & 6s failover', () => {
  const updTs = fs.readFileSync(path.join(SRC_ROOT, 'utils/appUpdater.ts'), 'utf8')
  const ghIdx = updTs.indexOf('fetchJsonWithTimeout<GithubReleasePayload>')
  const mirrorIdx = updTs.indexOf('DOMESTIC_MIRROR_PREFIXES')
  assert.ok(mirrorIdx > 0 && mirrorIdx < ghIdx, 'Domestic mirrors must be checked before direct GitHub Releases API')
  assert.ok(updTs.includes('gh-proxy.com') && updTs.includes('ghfast.top'), 'Must include dual China-friendly GitHub mirrors')
  assert.ok(
    updTs.indexOf('gh-proxy.com', mirrorIdx) < updTs.indexOf('ghfast.top', mirrorIdx),
    'gh-proxy.com must be tried before ghfast.top in DOMESTIC_MIRROR_PREFIXES',
  )
  assert.ok(updTs.includes('/apk/version.json'), 'Must support self-hosted /apk/version.json mirror when available')

  const javaSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, 'android/app/src/main/java/com/axiom/calculusgambit/AppUpdaterPlugin.java'),
    'utf8',
  )
  assert.ok(javaSrc.includes('call.getArray("urls")'), 'AppUpdaterPlugin must consume ordered multi-mirror urls array')
  assert.ok(javaSrc.includes('new byte[65536]') && javaSrc.includes('65536'), 'AppUpdaterPlugin must use 64KB buffered I/O')
  assert.ok(javaSrc.includes('setConnectTimeout(6000)'), 'AppUpdaterPlugin must use 6s fast connect timeout')
  assert.ok(javaSrc.includes('speedBps') && javaSrc.includes('sourceHost'), 'AppUpdaterPlugin must report speedBps and sourceHost')
  assert.ok(updTs.includes('expectedVersionCode') && updTs.includes('withVersionQuery'), 'appUpdater must append version query & pass expectedVersionCode')
  assert.ok(javaSrc.includes('Cache-Control') && javaSrc.includes('getPackageArchiveInfo') && javaSrc.includes('expectedVersionCode'), 'AppUpdaterPlugin must disable HTTP cache & reject stale cached APKs')
  const wfSrc = fs.readFileSync(path.join(FRONTEND_ROOT, '../.github/workflows/build-apk.yml'), 'utf8')
  assert.ok(wfSrc.includes('zhixi-v${APP_VERSION_NAME}.apk'), 'build-apk.yml must publish immutable versioned APK filename in version.json')
})

await runTest('人类手写数学表达归一化：省略括号(2x cos x^2)、点乘(·/.)、三角幂次、绝对值与简写全兼容', async () => {
  const mf = await loadTsModule('utils/mathFormat.ts')
  assert.equal(mf.normalizeHumanInputToSympy('2x cos x^2'), '2*x*cos(x^2)')
  assert.equal(mf.normalizeHumanInputToSympy('2xcosx^2'), '2*x*cos(x^2)')
  assert.equal(mf.normalizeHumanInputToSympy('2X cos x²'), '2*x*cos(x^2)')
  assert.equal(mf.normalizeHumanInputToSympy('2x·cos x^2'), '2*x*cos(x^2)')
  assert.equal(mf.normalizeHumanInputToSympy('2x.cos x^2'), '2*x*cos(x^2)')
  assert.equal(mf.normalizeHumanInputToSympy('0.5x^2'), '0.5*x^2')
  assert.equal(mf.normalizeHumanInputToSympy('sin 2x'), 'sin(2*x)')
  assert.equal(mf.normalizeHumanInputToSympy('sin2x'), 'sin(2*x)')
  assert.equal(mf.normalizeHumanInputToSympy('sin^2 x'), '(sin(x))^(2)')
  assert.equal(mf.normalizeHumanInputToSympy('sec^2(2x)'), '(sec(2*x))^(2)')
  assert.equal(mf.normalizeHumanInputToSympy('ln|x|'), 'ln(abs(x))')
  assert.equal(mf.normalizeHumanInputToSympy('e^2x'), 'exp(2*x)')
  assert.equal(mf.normalizeHumanInputToSympy('e^-x'), 'exp(-x)')
  assert.equal(mf.normalizeHumanInputToSympy('tg x + ctg 2x'), 'tan(x) + cot(2*x)')
  assert.equal(mf.normalizeHumanInputToSympy('sin x cos x'), 'sin(x)*cos(x)')
})

await runTest('十二个年级的数学关卡、练习题和本地进度隔离', async () => {
  const practice = await loadTsModule('utils/gradePractice.ts')
  assert.equal(practice.routes.length, 12)
  for (const route of practice.routes) {
    assert.equal(route.length, 7)
    for (const topic of route) {
      for (let offset = 0; offset < 6; offset++) {
        const deck = practice.makePractice(topic, offset)
        assert.equal(deck.length, 3)
        assert.equal(new Set(deck.map(q => q.question)).size, 3, topic)
        for (const q of deck) {
          assert.ok(q.question && q.hint && Number.isSafeInteger(q.answer))
        }
      }
    }
  }
  const store = await loadTsModule('utils/v5LearningStore.ts')
  const prefs = store.loadSubjectPrefs()
  store.saveSubjectPrefs({ ...prefs, grade: 1 })
  store.markGradeStage('math-1-0')
  store.markGradeStage('math-1-0')
  store.saveSubjectPrefs({ ...prefs, grade: 9 })
  assert.equal(store.loadSubjectPrefs().grade, 9)
  assert.deepEqual(store.gradeStages(), ['math-1-0'])
})

await runTest('第三笔片尾结算与光效以视频帧为准，跳帧时不会残留冲击波', async () => {
  const { drawFinisherFx, REVEAL_AT } = await loadTsModule('utils/finisherFx.ts')
  const effects = []
  const ctx = new Proxy({}, { get: (_, key) => () => effects.push(key) })
  for (const f of [12, 99, 115, 163, 208]) {
    effects.length = 0
    drawFinisherFx(ctx, f / 24)
    assert.equal(effects[0], 'clearRect')
    assert.ok(effects.includes(f === 115 ? 'stroke' : 'fill'), 'effect frame ' + f)
  }
  effects.length = 0
  drawFinisherFx(ctx, 170 / 24)
  assert.deepEqual(effects, ['clearRect', 'save', 'restore'])
  assert.equal(REVEAL_AT, 217 / 24)
  for (const file of ['third-stroke.mp4', 'third-stroke-end.jpg', 'atlas-mist.svg', 'third-stroke-sovereign.jpg']) {
    assert.ok(fs.statSync(path.join(FRONTEND_ROOT, 'public/assets', file)).size > 100)
  }
})

await runTest('茶馆播放器保留分集，只允许受支持的站内播放器', async () => {
  const { teaPlayerUrl, shortBiliCode } = await loadTsModule('utils/teaVideo.ts')
  assert.equal(shortBiliCode('分享 https://b23.tv/exampleXYZ?share_source=copy'), 'exampleXYZ')
  for (const link of ['https://b23.tv/tEWIJZ1','https://m.bilibili.com/video/BV193JS62EPF?p=23']) {
    const player = new URL(teaPlayerUrl(link))
    assert.equal(player.hostname, 'player.bilibili.com')
    assert.equal(player.searchParams.get('page'), '23')
    assert.equal(player.searchParams.get('bvid'), 'BV193JS62EPF')
  }
  assert.equal(teaPlayerUrl('https://bilibili.com.example.org/video/BV193JS62EPF'), undefined)
  assert.equal(teaPlayerUrl('javascript:alert(1)'), undefined)
  assert.ok(teaPlayerUrl('av12345').includes('aid=12345'))
})

await runTest('茶馆教师微课点赞与收藏跨页面保持，清理缓存后重置', async () => {
  const tea = await loadTsModule('utils/teahouseStore.ts')
  const item = { videoId: 'lecture-qa', teacherVerified: true, title: '示范课' }
  const post = tea.microLectureToTeaHousePost(item)
  tea.markLecture(post.id, 'likedByMe', true)
  tea.markLecture(post.id, 'bookmarkedByMe', true)
  assert.ok(tea.microLectureToTeaHousePost(item).bookmarkedByMe)
  assert.equal(tea.microLectureToTeaHousePost(item).likes, post.likes + 1)
  tea.clearTeaHouseUserCache()
  assert.equal(tea.microLectureToTeaHousePost(item).bookmarkedByMe, false)
})

await runTest('掌握度证据引擎：区分独立答对与订正/借力、三步迁移与24小时复测及全9类技能变式', async () => {
  const mastery = await loadTsModule('utils/mastery.ts')
  const store = await loadTsModule('utils/v5LearningStore.ts')
  store.clearLocalLearningCaches()

  // 1) Skill classification separates chain, product, derivative and all other 6 calculus types
  assert.equal(mastery.skillOf({ problemType: 'derivative', exprSympy: 'sin(x**2)' }), 'chain')
  assert.equal(mastery.skillOf({ problemType: 'derivative', exprSympy: 'x*sin(2*x)' }), 'product')
  assert.equal(mastery.skillOf({ problemType: 'derivative', exprSympy: '3*x**2 + 2*x' }), 'derivative')
  assert.equal(mastery.skillOf({ problemType: 'limit', exprSympy: '1/x' }), 'limit')
  assert.equal(mastery.skillOf({ problemType: 'inflection', exprSympy: 'x**5' }), 'inflection')

  const baseProb = (id, expr, overrides = {}) => ({
    problemId: id,
    originalNumber: 1,
    problemType: 'derivative',
    exprSympy: expr,
    wrongAttempts: 0,
    viewedAnswer: false,
    hintsUnlocked: 0,
    timeoutCount: 0,
    ...overrides,
  })

  const t0 = 1_700_000_000_000
  // 2) First wrong then corrected -> NOT independent ("初步理解")
  mastery.recordEvidence(baseProb('p1', 'sin(2*x)'), false, false, '', 'chain', t0)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0).stage, '待订正')
  mastery.recordEvidence(baseProb('p1', 'sin(2*x)', { wrongAttempts: 1 }), true, false, '', 'chain', t0 + 1000)
  let st = mastery.progress('chain', mastery.readEvidence(), t0 + 1000)
  assert.equal(st.stage, '初步理解', 'Corrected problem must NOT count as 独立答对')
  assert.equal(st.misses, 1)
  assert.equal(st.clean, 0)

  // 3) Helped / viewedAnswer / hint / timeout -> NOT independent ("初步理解")
  mastery.recordEvidence(baseProb('p2', 'cos(2*x+1)'), true, true, '', 'chain', t0 + 2000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 2000).stage, '初步理解')
  mastery.recordEvidence(baseProb('p3', 'exp(x**2+2)', { viewedAnswer: true }), true, false, '', 'chain', t0 + 3000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 3000).stage, '初步理解')
  mastery.recordEvidence(baseProb('p4', 'log(2*x**2+1)', { hintsUnlocked: 1 }), true, false, '', 'chain', t0 + 4000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 4000).stage, '初步理解')
  mastery.recordEvidence(baseProb('p5', 'sin(3*x)', { timeoutCount: 1 }), true, false, '', 'chain', t0 + 5000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 5000).stage, '初步理解')

  // 4) Clean independent solve -> 独立答对; clean step-3 transfer with distinct expression -> 迁移通过
  mastery.recordEvidence(baseProb('p6', 'sin(4*x)', { originalNumber: 1 }), true, false, '', 'chain', t0 + 6000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 6000).stage, '独立答对')
  // Duplicate signature step 3 must NOT pass transfer
  mastery.recordEvidence(baseProb('p7', 'sin(4*x)', { originalNumber: 3 }), true, false, '', 'chain', t0 + 7000)
  assert.equal(mastery.progress('chain', mastery.readEvidence(), t0 + 7000).stage, '独立答对')
  // Distinct signature step 3 passes transfer
  mastery.recordEvidence(baseProb('p8', 'log(4*x**2+1)', { originalNumber: 3 }), true, false, '', 'chain', t0 + 8000)
  st = mastery.progress('chain', mastery.readEvidence(), t0 + 8000)
  assert.equal(st.stage, '迁移通过')
  assert.equal(st.due, false)
  // After 24h -> due = true, recommendation prioritizes it
  const afterDay = t0 + 8000 + mastery.DAY + 1000
  st = mastery.progress('chain', mastery.readEvidence(), afterDay)
  assert.equal(st.due, true)
  assert.equal(mastery.recommend(mastery.readEvidence(), afterDay), 'chain')
  // Distinct clean solve after 24h -> 间隔复测通过
  mastery.recordEvidence(baseProb('p9', 'exp(sin(5*x))', { originalNumber: 1 }), true, false, '', 'chain', afterDay)
  st = mastery.progress('chain', mastery.readEvidence(), afterDay)
  assert.equal(st.stage, '间隔复测通过')
  assert.equal(st.due, false)

  // 5) All 9 skills generate 3 bounded problems + 3 matching-type alternatives
  for (const skill of Object.keys(mastery.lessons)) {
    const plan = mastery.trainingPlan(skill)
    assert.equal(plan.problems.length, 3, `${skill} must have 3 base steps`)
    assert.equal(plan.adaptive.alternatives.length, 3, `${skill} must have 3 alternative steps`)
    for (let i = 0; i < 3; i++) {
      assert.equal(plan.problems[i].problemType, plan.adaptive.alternatives[i].problemType)
      assert.notEqual(plan.problems[i].problemType, 'unsupported')
    }
  }

  // 6) clearLocalLearningCaches wipes mastery history cleanly
  store.clearLocalLearningCaches()
  assert.equal(mastery.readEvidence().length, 0)

  // 7) UI integration & safety guards
  const assignSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/ClassAssignments.tsx'), 'utf8')
  assert.ok(assignSrc.includes('讲评建议 · 须核验') && assignSrc.includes('?.['), 'ClassAssignments must guard unknown problemType safely')
  const battleSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/BattleArenaView.tsx'), 'utf8')
  assert.ok(battleSrc.includes('!initialBattle.practiceFocus') && battleSrc.includes('<MasteryPanel battle={battle} onStart={onPractice} />'),
    'BattleArenaView must disable demo auto-fill during practiceFocus and mount full-width MasteryPanel on settlement')
  const teacherSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/TeacherDashboardModal.tsx'), 'utf8')
  assert.ok(teacherSrc.includes('42 人合成演示数据') && !teacherSrc.includes('42 人脱敏教学样本'),
    'TeacherDashboardModal must honestly label demo class as synthetic data')
})

await runTest('全题型拍题精讲弹窗：Anime.js 分步动效、KaTeX 渲染、混合 SymPy 验算与三模式接入', () => {
  const modalSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/PhotoMathSolutionModal.tsx'), 'utf8')
  assert.ok(modalSrc.includes('AnimatedModal') && modalSrc.includes('animateSolutionChoreography') && modalSrc.includes('animateSingleStepReveal'),
    'PhotoMathSolutionModal must use AnimatedModal and Anime.js v5 choreography helpers')
  assert.ok(modalSrc.includes('data-anime-crest') && modalSrc.includes('data-anime-draw') && modalSrc.includes('data-solution-step') && modalSrc.includes('data-solution-seal'),
    'PhotoMathSolutionModal must annotate crest, SVG astrolabe, step cards, and answer seal for Anime.js')
  assert.ok(modalSrc.includes('SymPy 终值已验算') && modalSrc.includes('AI 分步精讲 · 须核验'),
    'PhotoMathSolutionModal must distinguish SymPy-verified answers from AI-only solutions honestly')
  assert.ok(modalSrc.includes('逐步推演') && modalSrc.includes('全部展开') && modalSrc.includes('<MathLatex'),
    'PhotoMathSolutionModal must provide guided step-by-step toggle and KaTeX formula rendering')
  assert.ok(modalSrc.includes('证明题') && modalSrc.includes('常微分方程') && modalSrc.includes('线性代数') && modalSrc.includes('微积分'),
    'DEMO_ALL_MATH_SOLUTIONS must demonstrate proof, ODE, linear algebra, and calculus')

  const motionSrc = fs.readFileSync(path.join(SRC_ROOT, 'utils/animeMotion.ts'), 'utf8')
  assert.ok(motionSrc.includes('export function animateSolutionChoreography') && motionSrc.includes('export function animateSingleStepReveal'),
    'animeMotion.ts must export solution modal choreography helpers')

  const hwSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/HomeworkUploadModal.tsx'), 'utf8')
  assert.ok(hwSrc.includes("api.solveMathImage(") && hwSrc.includes('<PhotoMathSolutionModal') && hwSrc.includes('全题型精讲'),
    'HomeworkUploadModal must wire solveMathImage API and PhotoMathSolutionModal')
  assert.ok(hwSrc.includes('openUnsupportedInSolutionModal') && hwSrc.includes('打开精讲弹窗'),
    'HomeworkUploadModal must bridge unsupported homework items into PhotoMathSolutionModal')
})

await runTest('全机型 Android WebView 视口与立绘适配守卫：禁止裸 dvh 单位与无上限立绘缩放', () => {
  // 1) index.html & index.css must define universal --vh fallback for Chromium < 108 WebViews
  const htmlSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'index.html'), 'utf8')
  assert.ok(htmlSrc.includes("'--vh'") && htmlSrc.includes("CSS.supports('height', '100dvh')"),
    'index.html must sync --vh on older Android WebViews lacking dvh')
  const cssSrc = fs.readFileSync(path.join(SRC_ROOT, 'index.css'), 'utf8')
  assert.ok(cssSrc.includes('--vh: 1vh;') && cssSrc.includes('@supports (height: 100dvh)') && cssSrc.includes('height: calc(var(--vh, 1vh) * 100);'),
    'index.css must provide 1vh fallback and @supports (height: 100dvh) upgrade')

  // 2) Scan ALL .ts/.tsx/.css files in frontend/src for bare dvh/svh/lvh units outside @supports
  const walk = (dir) => {
    const out = []
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name)
      if (ent.isDirectory()) out.push(...walk(full))
      else if (/\.(tsx?|css)$/.test(ent.name)) out.push(full)
    }
    return out
  }
  const bareDvhHits = []
  for (const file of walk(SRC_ROOT)) {
    const rel = path.relative(SRC_ROOT, file)
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, i) => {
      if (/^\s*(\*|\/\/)/.test(line)) return
      if (rel === 'index.css' && (line.includes('@supports (height: 100dvh)') || line.includes('--vh: 1dvh'))) return
      if (/\d+(?:\.\d+)?[dsl]vh\b/.test(line)) {
        bareDvhHits.push(`${rel}:${i + 1}: ${line.trim()}`)
      }
    })
  }
  assert.deepEqual(bareDvhHits, [], `Found bare dvh/svh/lvh units that break Android WebView < 108:\n${bareDvhHits.join('\n')}`)

  // 3) GalgameNovelOverlay standing portraits must NEVER use max-w-none and must clamp max-h-full
  const vnSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/GalgameNovelOverlay.tsx'), 'utf8')
  assert.ok(!vnSrc.includes('max-w-none'), 'GalgameNovelOverlay portraits must NOT use max-w-none (causes 2K intrinsic zoom overflow)')
  assert.ok(vnSrc.includes('max-h-full w-auto max-w-full object-contain object-bottom'),
    'GalgameNovelOverlay portraits must clamp both max-h-full and max-w-full')
})

await runTest('新手引导弹窗：Anime.js 5步交互引导、一键跳转、可重复查看与清理缓存重置', async () => {
  const tourSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/OnboardingTourModal.tsx'), 'utf8')
  assert.ok(tourSrc.includes('AnimatedModal') && tourSrc.includes("from 'animejs'") && tourSrc.includes('STEP 05'),
    'OnboardingTourModal must use AnimatedModal, Anime.js v5 and provide all 5 steps')
  assert.ok(!/\d+dvh/.test(tourSrc), 'OnboardingTourModal must not use bare dvh units')
  const wmSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/WorldMapView.tsx'), 'utf8')
  assert.ok(wmSrc.includes('<OnboardingTourModal') && wmSrc.includes('新手引导 · 5 步快速上手'),
    'WorldMapView must mount OnboardingTourModal and expose replay button in Profile')
  const store = await loadTsModule('utils/v5LearningStore.ts')
  localStorage.setItem('axiom_guide_tour_v1', '1')
  store.clearLocalLearningCaches()
  assert.equal(localStorage.getItem('axiom_guide_tour_v1'), null, 'clearLocalLearningCaches must reset onboarding tour flag')
})

await runTest('移动端 3D 棋盘 WebGL 防黑屏守卫：手机端禁用 EffectComposer、缓存纹理、首帧过渡并监听上下文丢失', () => {
  const boardSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/AxiomBoard3D.tsx'), 'utf8')
  assert.ok(boardSrc.includes('{!isMobile && (') && boardSrc.includes('<EffectComposer multisampling={highQuality ? 4 : 0}>'),
    'AxiomBoard3D must disable EffectComposer on mobile to prevent Android WebView MSAA/HalfFloat black screen')
  assert.ok(!boardSrc.includes('[1.5, 2.25]'),
    'AxiomBoard3D must cap mobile dpr to avoid WebView GPU FBO OOM')
  assert.ok(boardSrc.includes('webglcontextlost') && boardSrc.includes('webglcontextrestored'),
    'AxiomBoard3D must listen to webglcontextlost and webglcontextrestored for graceful recovery')
  assert.ok(boardSrc.includes('frames={isMobile ? 1 : Infinity}') && boardSrc.includes('onFirstFrame={handleFirstFrame}'),
    'AxiomBoard3D must bake mobile ContactShadows and fade out first-frame loading veil smoothly')
  const piecesSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/AxiomPieces3D.tsx'), 'utf8')
  assert.ok(piecesSrc.includes('marbleTextureCache') && piecesSrc.includes('compact = false'),
    'AxiomPieces3D must cache procedural marble textures and use 512px compact mode on mobile')
})

await runTest('复练记录按原题隔离，列表排序不改变曲线，提示与答错缩短间隔', async () => {
  const m = await loadTsModule('utils/reviewMemory.ts')
  const now = Date.now()
  const q = { entryId: 'wn-test', battleId: 'test', redMark: true, createdAt: new Date(now).toISOString() }
  const get = (i = 0) => m.getMemoryRetention(q, i, now)
  assert.equal(get(3).retentionPct, get().forecast(0))
  m.recordReview(q, 'correct', now)
  const pass = get()
  assert.equal(pass.retentionPct, 96)
  assert.equal(m.getMemoryRetention({...q, battleId: 'other'}).count, 0)
  m.recordReview(q, 'correct', now)
  assert.equal(pass.forecast(2), get().forecast(2))
  m.recordReview(q, 'help', now)
  assert.ok(get().forecast(1) < pass.forecast(1))
  m.recordReview(q, 'wrong', now)
  assert.equal(get().urgency, 'danger')
  assert.equal(get().count, 4)
  assert.ok(m.getMemoryRetention(q,0,now+86400000).retentionPct < get().retentionPct)
  localStorage.clear()
})

await runTest('全题型拍题精讲混排公式渲染：裸LaTeX兜底、$...$切分、不破坏幂次且MathLatex支持窄屏自适应缩放', async () => {
  const mathText = await loadTsModule('utils/mathText.ts')
  const mathFmt = await loadTsModule('utils/mathFormat.ts')

  // 1) Exact regression string from user iPhone screenshot (bare un-delimited LaTeX + mutated x²/t³)
  const stem = '补充. 设 \\alpha = \\int_{0}^{x^2} \\tan\\sqrt{t} \\, dt, \\beta = \\int_{0}^{\\sqrt{x}} \\sin t^3 \\, dt, 试证：当 x \\to 0^+ 时，\\alpha = o(\\beta)。'
  const stemSegs = mathText.tokenizeRichMath(stem)
  const inlineSegs = stemSegs.filter((s) => s.kind === 'inline').map((s) => s.value)
  assert.ok(inlineSegs.length >= 4, `Expected >=4 inline math segments from screenshot stem, got: ${JSON.stringify(stemSegs)}`)
  assert.ok(inlineSegs.some((v) => v.includes('\\alpha') && v.includes('\\int_{0}^{x^2}')), 'Must rescue \\alpha integral')
  assert.ok(inlineSegs.some((v) => v.includes('\\beta') && v.includes('\\sin t^3')), 'Must rescue \\beta integral separately for clean line wrap')
  assert.ok(inlineSegs.some((v) => v.includes('x \\to 0^+')), 'Must rescue x \\to 0^+')
  assert.ok(inlineSegs.some((v) => v.includes('\\alpha = o(\\beta)')), 'Must rescue \\alpha = o(\\beta)')
  // No raw LaTeX command may leak into any plain text segment!
  for (const s of stemSegs) {
    if (s.kind === 'text') {
      assert.ok(!/\\[a-zA-Z]+/.test(s.value), `Raw LaTeX leaked into plain text: ${s.value}`)
    }
  }

  // 2) Key concept with bare \alpha, \beta, \lim_{x\to 0^+} \frac{\alpha}{\beta} = 0
  const kc = '证明 \\alpha 是比 \\beta 高阶的无穷小，即证 \\lim_{x\\to 0^+} \\frac{\\alpha}{\\beta} = 0。'
  const kcSegs = mathText.tokenizeRichMath(kc)
  assert.equal(kcSegs.filter((s) => s.kind === 'inline').length, 3)
  assert.ok(kcSegs.every((s) => s.kind !== 'text' || !/\\[a-zA-Z]+/.test(s.value)))

  // 3) Explicit $...$ and $$...$$ plus currency guard
  const mixed = '共花费 $100 到 $200，其中 $x^2 + 1 > 0$ 且 $$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$。'
  const mixedSegs = mathText.tokenizeRichMath(mixed)
  assert.ok(mixedSegs.some((s) => s.kind === 'text' && s.value.includes('$100 到 $200')), 'Currency must not be parsed as math')
  assert.ok(mixedSegs.some((s) => s.kind === 'inline' && s.value === 'x^2 + 1 > 0'))
  assert.ok(mixedSegs.some((s) => s.kind === 'display' && s.value.includes('\\frac{1}{3}')))

  // 4) sanitizeLatexForKatex repairs Unicode superscripts & accidental JSON control chars
  assert.equal(mathText.sanitizeLatexForKatex('\\int_{0}^{x²} \\sin t³'), '\\int_{0}^{x^{2}} \\sin t^{3}')
  assert.equal(mathText.sanitizeLatexForKatex('\x0crac{\x08eta}{\x09an x}'), '\\frac{\\beta}{\\tan x}')

  // 5) formatHumanMathText must NOT corrupt ^2/^3 inside LaTeX strings
  assert.equal(mathFmt.formatHumanMathText('\\int_0^{x^2} \\sin t^3'), '\\int_0^{x^2} \\sin t^3')
  assert.equal(mathFmt.formatHumanMathText('2*x^2 + 3*x'), '2x² + 3x')

  // 6) Structural wiring guards: PhotoMathSolutionModal uses RichMathText & padded STEP, MathLatex uses autoFit
  const solSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/PhotoMathSolutionModal.tsx'), 'utf8')
  assert.ok(solSrc.includes('<RichMathText text={problem.stem} />'), 'PhotoMathSolutionModal must render stem via RichMathText')
  assert.ok(solSrc.includes('<RichMathText text={problem.keyConcept} />'), 'PhotoMathSolutionModal must render keyConcept via RichMathText')
  assert.ok(solSrc.includes('<RichMathText text={st.reasoning} />'), 'PhotoMathSolutionModal must render step reasoning via RichMathText')
  assert.ok(solSrc.includes("padStart(2, '0')"), 'Step badge must pad step number cleanly for >=10 steps')
  const latexSrc = fs.readFileSync(path.join(SRC_ROOT, 'components/MathLatex.tsx'), 'utf8')
  assert.ok(latexSrc.includes('ResizeObserver') && latexSrc.includes('左右滑动查看完整公式'), 'MathLatex must auto-fit wide display formulas and show scroll cue only on extreme overflow')
})

// Clean up tmp dir
fs.rmSync(TMP_DIR, { recursive: true, force: true })

console.log(`\n=== Result: ${passed} passed, ${failed} failed ===\n`)
if (failed > 0) process.exit(1)
