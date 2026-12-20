# 知汐（ZhiXi）—— 数理棋局 · 万象裂陆

> **浙理 AI 校园黑客大赛 · 赛题一（教育教学与学习支持）**  
> **核心理念**：从「看懂一道题」到「独立做对下一道」——将 SymPy 符号计算验算、AI 错因诊断、隐藏答案复练与遗忘曲线、全题型拍题精讲、一句话 AI 游戏工坊与师生班级作业统计融为一体。

---

## 一、在线体验与安装包
- **线上演示网址（Web / iOS Safari 添加到主屏幕）**：`https://47.242.224.16/`（评审访问方式见作品说明文档第七章）
- **GitHub 源码仓库**：`https://github.com/Aprlover/Hackthon`（最新分支 `feat/frontend`）
- **Android 安装包（APK）**：GitHub Releases `latest-apk`（支持应用内检测与更新）

---

## 二、开发环境与依赖清单

### 1. 运行环境要求
- **Python**：`3.12+`（推荐 Windows `py` 启动器或 Linux/macOS `python3`）
- **Node.js**：`20 LTS+` & `npm 10+`（用于前端依赖安装与 Vite 构建）
- **浏览器**：现代 Chromium / Edge / Chrome / Safari（支持 WebGL；Android 端支持 WebView 49+）

### 2. 核心依赖清单
- **后端（`requirements.txt`）**：`fastapi`、`uvicorn`、`pydantic`、`sympy`、`requests`、`python-dotenv`、`python-multipart`
- **前端（`frontend/package.json`）**：`react 19`、`vite 6`、`tailwindcss 4`、`three` / `@react-three/fiber`、`katex`、`animejs 5`、`jszip`、`pdfjs-dist`、`qrcode`、`lucide-react`、`@capacitor/android 7`

---

## 三、本地 3 分钟一键启动指南

### 第 1 步：配置环境变量（可选）
```powershell
# Windows PowerShell（Linux/macOS 使用 cp .env.example .env）
copy .env.example .env
```
- 如需体验**在线多模态拍题识图、全题型拍题精讲、AI 错因增强与 AI 游戏工坊生成**，请在 `.env` 中填入兼容 OpenAI 接口的 `VISION_API_KEY` / `VISION_BASE_URL` / `VISION_MODEL`。
- **不填 API Key 亦可完整本地运行**：内置高数示范局、SymPy 符号判题、原题隐藏答案复练、单题动态遗忘曲线、全题型精讲离线 4 题示例、8 大学科视觉小游戏、课件本地解析与教师端免密示范舱全部开箱可用。

### 第 2 步：安装后端依赖
```powershell
pip install -r requirements.txt
```

### 第 3 步：安装前端依赖并构建静态产物
```powershell
cd frontend
npm.cmd install        # Linux/macOS 使用 npm install
npm.cmd run build      # 生成 frontend/dist
cd ..
```

### 第 4 步：启动单进程服务（同时托管 API 与前端界面）
```powershell
# Windows
py -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Linux / macOS
python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
打开浏览器访问：**`http://127.0.0.1:8000`**（接口文档：`http://127.0.0.1:8000/docs`）。  
*(开发联调模式可额外在 `frontend/` 下运行 `npm.cmd run dev`，通过 `http://127.0.0.1:5173` 热重载访问。)*

---

## 四、自动化回归验证命令

```powershell
# 1. 前端 52 项单元与架构守卫测试（含 SymPy 公式归一化、掌握度证据引擎、新手引导、防裸 dvh 守卫）
cd frontend
npm.cmd test
cd ..

# 2. 后端 6 套核心回归测试（高阶极值/拐点/极限判题、全题型混合验算、班级作业、公开演示限流）
py backend/test_review_math.py -v
py backend/test_assignments.py
py backend/test_learning_api.py
py tests/test_math_engine.py
py tests/test_classroom.py
py tests/test_public_demo.py
```

---

## 五、目录结构速览
- `backend/`：FastAPI 服务端、SymPy 隔离判题进程（`math_engine.py` / `math_worker.py`）、多模态拍题与全题型精讲（`vision_service.py`）、自适应三步训练（`adaptive_practice.py`）、班级作业与逐题错误率统计（`assignments.py` / `classroom.py`）、公开演示限流中间件（`public_demo.py`）。
- `frontend/src/`：React 19 + TypeScript 前端应用，包含万象裂陆地图、新手引导、全题型拍题精讲（Anime.js 弹窗）、3D 阿克西姆棋盘、隐藏答案复练与单题遗忘曲线、万象游戏工坊、课件大白话精讲、弈理茶馆与教师工作台。
- `frontend/android/`：Capacitor 7 Android 原生工程与自动更新/本地通知插件。
- `content/`：内置高数示例题库与目标专项题库。
- `frontend/CONTEST.md` & `frontend/SOURCES.md`：合规边界、人工投入说明与完整开源/素材许可核对表。

---

## 六、合规与隐私边界
- 源码包**不包含** `.env`、个人真实作业照片（`test_photos/`）或本地数据库文件。
- 拍题前内置本地裁剪与画笔涂黑遮挡姓名学号功能，图片仅在内存识别后立即丢弃，不落盘留存。
- AI 生成内容与错因推测均显式标注「须结合教材或教师核验」，不替代正式成绩评定。
