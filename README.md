# 数理棋局（Calculus Gambit）· 团队协作基线 v1

> 浙理 AI 校园黑客大赛 · 赛题一｜教育教学与学习支持（截止：2026-12-20 23:59）  
> 详细方案见 `docs/plan-v3.5.md`，三人分工与目录隔离规范见 `docs/team_division.md`。

---

## 一、5 分钟本地一键跑起来

### 1. 环境前置
- **Python 3.12+**（后端 FastAPI + SymPy 验算）
- **Node.js LTS**（仅前端修改时需要；若只跑已构建好的界面，可跳过前端步骤）

### 2. 配置环境变量（含 API Key，严禁提交到 Git！）
```powershell
# 复制脱敏模板为本地 .env，然后填入智云杭州 AIStore 的 VISION_API_KEY
copy .env.example .env
```
*(不填 Key 也可完整游玩 4 套内置示范局与目标专项题库。)*

### 3. 安装依赖并启动服务
```powershell
# 1) 安装后端依赖
pip install -r requirements.txt

# 2) 构建前端（首次拉取或修改前端后执行；Windows PowerShell 请用 npm.cmd）
cd frontend
npm.cmd install
npm.cmd run build
cd ..

# 3) 启动单服务（同时托管后端 API 与前端页面）
py -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
打开浏览器访问：**http://127.0.0.1:8000**

---

## 二、常用自检命令

```powershell
# 1. 后端 SymPy 与核心接口单元测试
py tests/test_math_engine.py

# 2. 视觉模型 API 连通性诊断
py scripts/test_api_keys.py

# 3. 批量真实作业图 & 手写答案图识别精度基准测试
#    (把真图放到 test_photos/questions/ 与 test_photos/answers/，该目录已 gitignore 不上传)
py scripts/benchmark_vision.py
```

---

## 三、三人独占目录规范（严禁跨目录直接改他人代码）

| 成员 | 角色 | 独占修改目录 | 当前交接后核心任务 |
|---|---|---|---|
| **A（前端主程）** | 3D 棋盘、UI、动画 | `frontend/src/` | 已完成 v1 P0 + 手机竖屏适配 + 全分支闭环；后续仅响应 S0 真机 Bug |
| **B（后端主程）** | 识图调优、测试、部署 | `backend/`、`scripts/`、`tests/` | 20 张手机实拍/手写压测调优 + 完整回归测试 + 限流稳健性 + 国内公网 HTTPS 部署 |
| **C（制片/资产/QA）** | 素材、题库、QA、交付 | `frontend/public/assets/`、`content/`、`test_photos/`、`docs/` | 采集 20 张脱敏真图 + 扩充核验 24+ 题库 + 统一 2D 美术画风 + 真机盲测 + 说明书与 3 分钟演示视频 |

---

## 四、安全红线（推送前必查）
- **严禁提交 `.env`**（内含真实 API Key）及 **`test_photos/`**（可能含个人作业照片）——两者均已写入 `.gitignore`。
- **严禁在群里明文群发截图暴露完整 API Key**；如需共享测试 Key，请在私聊或安全渠道单独分发并配置到本地 `.env`。
