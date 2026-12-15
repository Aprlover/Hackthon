# v3.6 给 A 的课堂接口交接

所有路径沿用游戏当前同域的相对地址，其余战局和错题本字段继续可用。教师从工作台手动输入访问密钥，仅在教师请求上送 `X-Teacher-Key`。在服务器私下设置 `GAMBIT_TEACHER_KEY`，它和 Caddy 的评委试玩密码是两套凭据。教师密钥缺失时教师操作返回 503，错误密钥返回 403。前端源码、打包配置和给学生的链接均不保存教师密钥。

## 课堂和错题核验

| 调用 | 身份 | A 要使用的字段 |
|---|---|---|
| `GET /api/teacher/analytics?includeDemoClass=true` | 教师 | `totalAttempts`、`activeStudentsMock`、`activeStudents`、`overallAccuracy`、`byProblemType`、`topMistakes`、`aiTeachingSuggestion`、`dataNotice`。百分比和比例是 0–1，未传演示参数时只聚合实测数据。 |
| `POST /api/teacher/tasks` | 教师 | 传 `{"title":"课堂小测","problemTypes":["derivative","extrema"],"count":3,"mode":"challenge","teacherNote":"注意内层导数"}`。返回 `taskCode`、`title`、`problemCount`、`createdAt`。 |
| `POST /api/teacher/tasks/{taskCode}/start` | 学生 | 无请求体，直接返回现有 `BattleState`。界面按 **6 位数字字符串**处理口令，每次创建时动态返回。相同口令使用同一组选题，各学生拥有独立战局。 |
| `POST /api/wrong-notebook/{entryId}/request-verify` | 学生 | 传 `{"studentQuestion":"这一步为什么要乘内层导数？"}`，读取 `status`。用本人错题本里的 `entryId`。 |
| `GET /api/teacher/verify-queue` | 教师 | 返回数组，每项含 `entryId`、`problemType`、`stem`、`standardDisplay`、`studentQuestion`、`status`、`requestedAt`。 |
| `POST /api/wrong-notebook/{entryId}/teacher-verify` | 教师 | 传 `{"teacherComment":"按链式法则补乘内层导数。","approved":true}`。批准后的状态为 `approved`，退回为 `needs_revision`。 |

学生重新读取 `GET /api/wrong-notebook` 即可得到 `teacherVerified`、`teacherComment`、`verificationStatus`。状态为 `not_requested`、`pending`、`approved` 或 `needs_revision`。评委使用各自的 HTTPS 浏览器会话时，进度和错题本按访客隔离。普通本机开发模式共用该开发实例的档案，双会话联调用带 HTTPS 的试玩环境。分布和错因只统计新版中经过判题的作答，解析待确认与超时不会计成错答。

## 微视频和讲义拍图

| 调用 | 身份 | A 要使用的字段 |
|---|---|---|
| `GET /api/teacher/videos?topic=derivative` | 学生或教师 | 返回卡片数组。学生可见已发布项，教师带密钥还能查看草稿。播放类型用 `sourceType` 判断。 |
| `POST /api/teacher/videos` | 教师 | 外链 JSON 提供 `title, topic, videoUrl, sourceType:"link", teacherVerified`。本地文件用 multipart 的 `file, title, topic, teacherVerified`，MP4/WebM 单文件上限为 25 MiB，返回本站 `videoUrl`。已上传文件也可用其本站地址以 `sourceType:"upload"` 提交 JSON 更新。 |
| `POST /api/teacher/videos/generate-script` | 教师 | 传 `{"topic":"derivative","title":"链式法则","focusExpr":"sin(x**2)"}`。返回带 `scenes` 的 `ai_storyboard` 草稿，分镜含 `durationSec, heading, latex, narration`。 |
| `POST /api/vision/extract-notes` | 学生 | 传 `imageBase64, sourceDeclaration`，返回 `title, keyPoints, suggestedProblems, notice`。只有通过 SymPy 的支持题才出现在 `suggestedProblems`，并附 `standardDisplay, standardLatex, sympyVerified`。知识点和讲解本身仍须师生核验。 |

教师审阅后，将 `{"videoId":"接口返回的 ID","teacherVerified":true}` 发送到视频 POST 接口发布，传 `false` 可以撤回。已发布且本站托管的视频可把 `videoUrl` 放到播放器。未发布上传视频的教师预览应带密钥获取文件，再用临时对象 URL 播放。公开链接由浏览器打开，能否嵌入播放器取决于链接本身和提供方。

常用错误状态为 403 无教师权限、404 资源或口令不存在、409 核验请求已处理、413 内容超限、415 媒体类型不支持、422 字段或模型结果无效、429 限流、503 模型或教师权限配置暂不可用。错误提示读取 `detail`。

## 给 A 快速生成课堂口令

本机启动游戏后，在 PowerShell 用当前会话的教师密钥生成可用口令。线上测试把地址替换成已部署的 HTTPS 域名，并满足试玩入口的鉴权要求。

```powershell
$uri = 'http://127.0.0.1:8000/api/teacher/tasks'
$head = @{ 'X-Teacher-Key' = $env:GAMBIT_TEACHER_KEY }
$body = '{"title":"课堂联调","problemTypes":["derivative","extrema"],"count":3,"mode":"challenge"}'
$task = Invoke-RestMethod -Uri $uri -Method Post -Headers $head -ContentType 'application/json' -Body $body
$task.taskCode
```

样本请用 C 提供的脱敏或合成材料。拍照原图仅在识图请求中处理，上传并发布的教学视频保存在服务器的数据目录内。未配置真实模型时，手动视频外链、课堂挑战、错题核验和合成看板仍可联调。
