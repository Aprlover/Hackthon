# Android 访客接口部署与验收

目标为 https://47.242.224.16 ，分支 feat/frontend。先备份现有配置与数据库，在服务目录按当前部署方式更新同一提交的 backend 包（含 learning_game.html），安装项目锁定的依赖并重启 backend.main:app。保留现有数据库、模型配置、会话密钥及教师密钥。使用 GAMBIT_PUBLIC_DEMO=1，设置强随机 GAMBIT_SESSION_SECRET，验证 VISION_API_KEY 和多模态模型可用。不要把密钥放入 APK。

## 网关
现网 Caddy 的 APK guest mode 对生成和识图预检返回 403。只扩展既有访客路由白名单，保留网站 Basic Auth、教师鉴权、限流与 HTTPS。Origin 不是身份凭证。沿用已有访客保护，配置模型额度上限和监控。API 应直接反代，不能跳到登录页。以下路径需支持 OPTIONS 以及所列方法。
- GET /api/health
- POST /api/ai/generate-game、/api/ai/summarize-courseware
- POST /api/vision/extract-problems、/api/vision/recognize-answer、/api/vision/extract-notes
- GET、POST /api/teahouse/posts 和 POST /api/teahouse/posts/{postId}/react

保留原有学习和做题路径。转发 Origin、真实客户端地址与协议。让 FastAPI 统一处理 CORS，避免代理重复添加响应头。Android 来源为 http://localhost ，允许携带凭据。识图请求上限 12 MiB（含编码），模型请求反代超时建议 90 秒。验证 Caddy 配置再重载。

## 验收
先在仓库根目录运行 python backend/test_learning_api.py。以下命令不需要密钥。
~~~sh
base=https://47.242.224.16
curl -i -H 'Origin: http://localhost' "$base/api/health"
for path in ai/generate-game vision/extract-problems; do
  curl -i -X OPTIONS "$base/api/$path" -H 'Origin: http://localhost' -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type'
done
curl -i "$base/api/ai/generate-game" -H 'Origin: http://localhost' -H 'Content-Type: application/json' -d '{"topicPrompt":"算法复杂度，星际航行三关","subject":"Python","templateId":"order_duel","outputFormat":"dsl_json"}'
~~~
健康检查应显示 visionConfigured 与 learningAiConfigured 均为 true。预检应为 2xx、单个 Allow-Origin 匹配来源、Allow-Credentials 为 true。生成响应须含 dslSpec.duelRounds。用安装最新 APK 的手机关闭 Wi-Fi，确认服务器设置未被旧局域网地址覆盖，生成游戏并完成一关，再拍一张不含个人信息的导数题确认识别结果正确。401/403 先检查网关，502/503 排查模型服务。验收失败可恢复此前的服务版本与网关配置。
