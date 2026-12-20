# 班级作业、扫码与茶馆部署

适用于 feat/frontend。APK 流程只发布客户端，公网还要更新同一提交的后端、网页和 Caddy。旧版战局未保存试卷关联，无法补算历史错误率。只验证新发布的测试卷。

## 发布顺序

1. 由服务器维护者备份当前 Caddy 配置，记录现用程序目录与版本，在线备份主 SQLite、访客库和视频目录。保留现有会话密钥、教师密钥、TLS、网站试玩密码、模型配置与已有 APK 下载及 AI 路由。
2. 在服务器核对提交。若沿用仓库 systemd 布局，在仓库根目录执行下列命令，将 SHA 替换为交接单完整提交号。现网若使用其他部署方式，沿用现网方式构建同一提交的 frontend/dist，更新完整 backend 包，重启 backend.main:app。启用 GAMBIT_PUBLIC_DEMO=1，保留稳定的 GAMBIT_SESSION_SECRET，配置非空的 GAMBIT_TEACHER_KEY。只信任本机反代的转发头。首次启动自动新增五张表，无须删库。

~~~sh
git fetch origin feat/frontend
git show -s --oneline SHA
sudo bash scripts/deploy/release.sh "$PWD" SHA
cd /opt/calculus-gambit/current
.venv/bin/python -B backend/test_assignments.py
curl -fsS http://127.0.0.1:8000/api/health
~~~

3. 将该提交的 backend/classroom.caddy 保存到 /etc/caddy/classroom.caddy。在现有站点的 **route 内部最前面** 添加下行。若旧规则没有 route，把原有 APK 白名单、拒绝规则及 Basic Auth 和反代按原顺序放到同一 route 内的 import 之后，避免全局 basic_auth 提前执行。保留原有压缩、限流、证书等设置。不要直接用仓库的整站模板覆盖现网。片段默认上游为 127.0.0.1:8000。若实际端口不同请同步调整。

~~~caddyfile
import /etc/caddy/classroom.caddy
~~~

仅由 FastAPI 返回 CORS，保留 Origin、Cookie、Set-Cookie、X-Teacher-Key 和 X-Forwarded-Proto。APK 允许来源为 http://localhost、https://localhost、capacitor://localhost。来源不能代替教师鉴权。网关不转发网站的 Authorization。按仓库部署示例验证后重载。

~~~sh
sudo bash -c 'set -a; . /etc/calculus-gambit/caddy.env; exec caddy validate --config /etc/caddy/Caddyfile' && sudo systemctl reload caddy
~~~

## 接口

以下接口预检使用 OPTIONS，具体路径匹配见同目录 classroom.caddy。教师请求在应用中使用 X-Teacher-Key。密钥不得写入二维码或 APK。

| 用途 | 方法和路径 |
| --- | --- |
| 班级与发卷 | GET、POST /api/teacher/classes 和 /api/teacher/tasks |
| 教师统计、核验 | GET /api/teacher/tasks/{六位码}/stats、/api/teacher/analytics、/api/teacher/verify-queue |
| 学生 | POST /api/student/enroll、/api/student/leave；GET /api/student/inbox |
| 扫码 | GET /?join=六位码 内部改写至 /api/student/join/{六位码}，验证作业存在后提供网页。允许静态资源，普通 / 保持原登录 |
| 入局 | POST /api/teacher/tasks/{六位码}/start、/api/stories；GET /api/battles/{id}；POST /api/battles/{id}/submit、timeout、adjust-difficulty、reveal-answer |
| 错题与微课 | GET /api/wrong-notebook；POST /api/wrong-notebook/{id}/request-verify、teacher-verify、clear；GET、POST /api/teacher/videos；POST /api/teacher/videos/generate-script；GET /uploads/videos/{id} |
| 茶馆 | GET、POST /api/teahouse/posts；POST /api/teahouse/posts/{id}/react |

## 公网验收与回滚

~~~sh
base=https://47.242.224.16
curl -sSi "$base/" | head -n 1
for path in teahouse/posts student/inbox teacher/analytics; do
  curl -sS -H 'Origin: https://localhost' -o /dev/null -w "$path %{http_code}\n" "$base/api/$path"
done
curl -i -X OPTIONS "$base/api/teacher/tasks" -H 'Origin: https://localhost' -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type,x-teacher-key'
~~~

预期普通站点仍需登录。茶馆与收件箱返回 200，未授权统计返回 FastAPI 的 JSON 403。预检为 2xx，允许来源与请求一致，Allow-Credentials 为 true。用真实测试作业的六位码打开扫码页应为 200，未发放的六位码为 404。若返回 APK guest mode 文本或登录框，检查规则顺序和现网额外代理。

安卓关闭 Wi-Fi，测试茶馆发帖、点赞、收藏。教师密钥登录 → 课堂挑战码 → 创建测试班。学生从「课堂码」输入八位班级码。发布并推送给全班，已入班学生在地图页前台约 15 秒内收到新作业，回到地图或恢复网络时补拉。退出应用不会唤起系统通知。加入过班级的访客在有效会话内续期，连续七天未使用、换设备、换浏览器或清理 Cookie 后可能成为新身份，需重新加入。

测试三位学生，其中一位未答，一位首次答错后订正，一位首次答对。教师打开对应作业的逐题错误率并刷新，应显示 2 人作答、1 人未答、1 人首错、1 人订正、50%。未作答显示暂无作答。超时、查看答案、无法解析的输入不算首次提交。匿名身份按同一访客去重，六位码直接参与者也计入当次作业，退出班级不删除历史成绩。另用新浏览器扫二维码确认无需先选科。

如有异常，恢复原网关配置，验证并重载，再切回上一版服务目录并重启。保留新增表和已有答题数据，避免用旧快照覆盖上线后新增的作答。
