# 数理棋局 · Android APK 云端打包与真机联调说明

## 1. 一键获取最新 Android APK（无需本机装 Android Studio）
1. 打开仓库 GitHub Actions 页面：`https://github.com/Aprlover/Hackthon/actions/workflows/build-apk.yml`
2. 每次推送 `frontend/` 代码到 `feat/frontend` 或 `main` 时，云端会自动编译最新 APK（约 2 分钟）。
3. **正式发布换公网地址**：点击右上角 **Run workflow**，在 `api_base_url` 输入框填入队友 B 部署的 24 小时公网地址（例如 `https://axiom.example.com`），点击运行即可打出正式版 APK。
4. 构建变绿后，进入该次运行详情页，在底部 **Artifacts** 点击下载 `calculus-gambit-apk`，解压得到 `calculus-gambit-android.apk`，传到 Android 手机安装即可。

## 2. 已安装 APK 内热切换后端地址（3 秒切服）
- 打开 App → 底部 **「我的」** → **「服务连接」** → 输入新后端地址（校园网开发机如 `http://10.106.14.88:8000` 或公网 `https://...`）→ 点击 **「保存并重连」**，会自动检测 `/api/health` 连通性并生效，无需重新打包。

## 3. 需同步给队友 B（后端公网部署）的 APK 兼容性提醒
- 正式版 APK 内嵌前端静态资源（首屏 0 流量秒开），运行源为 `http://localhost`；在 `PUBLIC_DEMO=true` 模式下，后端需允许来自 `http://localhost`、`https://localhost`、`capacitor://localhost` 的跨域（CORS）请求，且对 `/api/*` 路由不弹出浏览器原生 Basic Auth 弹窗。
