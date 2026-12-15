# 《数理棋局》校赛部署与 B 验收

A 的验收包应包含手机可访问的 HTTPS 链接、试玩用户名和密码、Git 提交号、双网络测试结果和 20 图复核结果。只把试玩凭据给授权的验收人员。

## 服务器准备

首轮组内验收用团队授权的中国香港 Linux 云主机和自有域名。中国内地正式版使用有权限的内地主机、适用的已备案域名和接入手续。两种环境使用同一套发布脚本。服务器需要 Python 3.12 或更新版本及 venv、Node.js 24 及 npm、Git、curl、systemd、Caddy 2.8 或更新版本。域名解析到服务器公网 IP，对公网开放 80 和 443，管理用 SSH 仅对管理网络开放。8000 由 Caddy 从本机访问。

在专用服务器上，从包含已确认前后端提交的仓库目录执行。已有业务在同一 Caddy 实例上运行时，先把站点配置合入现有配置，保留其他站点。

```bash
sudo useradd --system --user-group --home-dir /var/lib/calculus-gambit --shell /usr/sbin/nologin gambit
sudo install -d -m 0700 /etc/calculus-gambit
sudo install -m 0600 scripts/deploy/app.env.example /etc/calculus-gambit/app.env
sudo install -m 0600 scripts/deploy/caddy.env.example /etc/calculus-gambit/caddy.env
sudo install -m 0644 scripts/deploy/calculus-gambit.service /etc/systemd/system/calculus-gambit.service
sudo install -D -m 0644 scripts/deploy/caddy-demo.conf /etc/systemd/system/caddy.service.d/calculus-gambit.conf
sudo install -m 0644 scripts/deploy/Caddyfile /etc/caddy/Caddyfile
```

首装时运行一次以上命令。分别用 `openssl rand -hex 32` 生成 `GAMBIT_SESSION_SECRET` 和 `GAMBIT_TEACHER_KEY`，填入 `app.env`。用 `caddy hash-password` 交互输入试玩密码，把输出的哈希放进 `caddy.env` 的单引号内，并填写真实域名和用户名。保持会话密钥稳定，以免更新后用户失去已有的访客会话。识图上线前在 `app.env` 私下填写模型配置和密钥。需要预置漫画时让 `IMAGE_API_KEY` 留空。

教师联调用 [课堂接口交接](classroom-handoff.md)。上传视频保存在数据目录下的 `uploads/videos/`，保留该目录以便后续发布使用。SQLite 已启用 WAL。

```bash
sudo bash -c 'set -a; . /etc/calculus-gambit/caddy.env; exec caddy validate --config /etc/caddy/Caddyfile'
sudo systemctl daemon-reload
sudo systemctl enable calculus-gambit caddy
sudo bash scripts/deploy/release.sh "$PWD" <要上线的Git提交号>
sudo systemctl restart caddy
```

发布脚本从指定提交构建，在启用之前执行后端和公网模式 HTTP 测试。更新前用 SQLite 在线备份复制已有存档。健康检查失败时恢复上一版程序链接。备份留在 `/var/lib/calculus-gambit/backups`。用 `journalctl -u calculus-gambit -u caddy` 看状态。服务异常时发给团队的是时间、路径和错误类型，避免包含模型密钥、入口密码、照片和识别内容。

## 给 A 的真机验收

| 项目 | 实机记录 |
| --- | --- |
| 校园 Wi‑Fi | 设备、浏览器、时间、网址，两种入口里至少用一个打完一局 |
| 手机蜂窝 | 关闭 Wi‑Fi，用 4G 或 5G 打完一局 |
| 中途切换 | 正在作答时切换到另一网络，继续这局并结算 |
| 识图和回退 | 配置密钥后用脱敏示范图确认拍照出题。模型不可用时验证内置题库和预置漫画 |
| 上线版本 | 提交号、部署地域、审核人和遗留问题 |

## 20 图识别基准

把 C 的脱敏照片放在本地的 `test_photos/questions` 和 `test_photos/answers`，每组 10 张。整个 `test_photos` 目录已被 Git 忽略。题图要标注版面上的真实题目数量，包含应当标记为暂不支持的题。答案图要标注 `derivative`、`extrema`、`inflection`、`definite_integral` 中适用的真实题型。

在 `test_photos/manifest.json` 里为每张图各填一项，结构如下。示例各显示一项，实测清单须各有 10 项。

```json
{
  "questions": [{"file": "q01.jpg", "expectedCount": 3}],
  "answers": [{"file": "a01.jpg", "problemType": "definite_integral"}]
}
```

```powershell
py scripts/benchmark_vision.py capture --output test_photos/results.json
py scripts/benchmark_vision.py score --report test_photos/results.json --review test_photos/review.json
```

人工逐项比对原图和识别结果，在 `review.json` 记录获得通过的条数，如 `{"questions/q01.jpg": 2, "answers/a01.jpg": 1}`。题目要核对题型、表达式、积分上下限和暂不支持项。手写答案经确认条改一处内可用记 1，其他记 0。漏识别或模型请求失败不能计入通过条数。题图按真实题数计算，手写按 10 张计算，门槛分别为 80% 和 60%。
