# 拍题精讲后端热修说明（`vision_service.py`）

> 适用版本：知汐（Axiom / Calculus Gambit）后端服务  
> 涉及文件：`backend/vision_service.py`、`backend/test_review_math.py`  
> 适用场景：**2026 年 12 月 21–23 日线上初审期间**，在不改动已提交 APK 与 GitHub 截稿分支的前提下，对线上服务器 `47.242.224.16` 进行纯 Bug 热修。

---

## 一、问题现象与根因

实测 `POST /api/vision/solve-math-image` 拍摄变上限积分证明题时，出现以下两类后端问题：

1. **分步推导退化为 `1 / 1 步` 循环论证**
   - 视觉模型偶尔出现键名漂移（例如返回 `solutionSteps`、`title`、`explanation`、`formula` 而非 `steps`、`stepTitle`、`reasoning`、`formulaLatex`），或直接返回空 `steps: []` / 敷衍文案（如“证明见解析步骤”）。
   - 旧版解析逻辑未兼容键名漂移，且缺少空步骤质量校验与自动重试，导致直接落入单步兜底。
2. **单反斜杠 LaTeX 在 JSON 解码时被破坏**
   - 模型输出 JSON 字符串时常漏写双反斜杠，导致 `\frac`、`\beta`、`\tan`、`\to`、`\right` 在 `json.loads()` 中被误解码为控制字符 `\x0c`（换页）、`\x08`（退格）、`\x09`（制表）、`\x0d`（回车），甚至在 `.strip()` 时被直接裁掉，引发解析报错或公式残缺。

---

## 二、后端代码改动清单

### 1. `backend/vision_service.py`

- **JSON LaTeX 转义修复与安全解析**
  - 新增 `_JSON_AMBIGUOUS_LATEX_RE` 与 `_sanitize_json_latex_escapes(json_text)`：仅在 JSON 字符串字面量内部扫描单反斜杠，对紧跟 LaTeX 命令名（如 `beta`、`frac`、`neq`、`right`、`tan`、`to` 等）的 `\b` / `\f` / `\n` / `\r` / `\t` 自动双写转义，保留合法的 `\n` 换行、`\"`、`\\` 与 `\uXXXX`。
  - 新增 `_restore_corrupted_latex_controls(text)` 并在 `_clip_str()` 中**先还原控制字符再执行 `.strip()`**，防止开头 `\x0crac`（`\frac`）被误删。
  - 新增 `_parse_llm_json(raw)`，统一替换 `generate_classroom_json`、`extract_problems_from_image` 与 `solve_math_from_image` 中的原始 `json.loads()` 调用，并在启发式过度转义时自动回退原始清洗串。
- **强化 `SOLVE_ALL_MATH_SYSTEM_PROMPT` 与旧版 APK 兼容的人类可读文本清洗（`_humanize_math_prose`）**
  - 明确区分讲解字段（`stem`、`keyConcept`、`steps[].stepTitle`、`steps[].reasoning`、`finalAnswer`、`pitfallWarning`）与纯公式字段（`stemLatex`、`steps[].formulaLatex`、`finalAnswerLatex`）：讲解字段统一输出人类可直接阅读的中文与常规 Unicode 数学符号（如 `x²`、`√(4-x²)`、`1/4`、`y ≥ 0`、`[a, b]`），**不输出 `$` 与 LaTeX 反斜杠源码**，确保已提交的旧版 APK 也能清爽展示；复杂公式统一放入 `stemLatex` / `formulaLatex` 交由 KaTeX 渲染，并提示过长连等式分行避免竖屏截断。
  - 新增 `_humanize_math_prose()` 后端兜底清洗：即使模型偶尔在讲解字段中漏出 `$...$`、`\frac{a}{b}`、`\sqrt{...}`、`\bar{y}`、`\int_a^b`、`\ge`、`\sin` 等写法，也会自动转成 `a/b`、`√(...)`、`ȳ`、`∫(a→b)`、`≥`、`sin` 等自然可读文本，彻底消除满屏 `$` 和反斜杠。
  - 强制要求每道题输出 **2~6 步**实质推导，并给出 3 步完整示例，禁止只写 1 步或“证明见解析步骤 / 略”等空话。
- **键名漂移兼容与步骤提取（`_extract_solved_steps`）**
  - 外层步骤数组兼容 `steps`、`solutionSteps`、`solution_steps`、`derivationSteps`、`derivation`、`analysisSteps`、`process`（同时兼容多行编号字符串自动切分）。
  - 内层字段兼容 `stepTitle`/`title`/`heading`、`reasoning`/`explanation`/`content`/`analysis`、`formulaLatex`/`formula`/`latex`/`equation`。
  - 纯公式步骤（有 `formulaLatex` 无文字）自动补全引导句，不再丢弃。
- **空步骤 / 敷衍步骤自动重试与友好兜底（`_needs_step_repair`）**
  - 新增 `_HOLLOW_STEP_RE` 检测空洞步骤；若主模型返回空步骤或单步敷衍文案，自动触发一次纠偏重试（优先切换至 `VISION_FALLBACK_MODEL`，否则附加显式步骤要求提示词重试，上限 `max_tokens=3000`）。
  - 若重试后仍无步骤，不再输出循环论证文案，改为基于 `keyConcept` 与 `finalAnswer` 组织“思路要点（简略）”并提示框选放大单题重拍。

### 2. `backend/test_review_math.py`

- 新增 `test_solve_math_json_latex_repair_key_drift_and_empty_step_retry`，覆盖：
  1. 单反斜杠 LaTeX JSON 完整解析与控制字符修复（含开头 `\x0crac` 在 `.strip()` 前还原）；
  2. `solutionSteps` / `title` / `explanation` / `formula` 键名漂移与纯公式步骤保留；
  3. 主模型返回 `steps: []` 时自动触发第二次模型调用并采纳完整多步结果。

---

## 三、本地测试验收结果

在 `E:\hackmaster` 下已实测通过：

- **后端单元测试**：`backend/test_review_math.py` **7 / 7 通过**（含新增的 JSON LaTeX 修复、键名漂移与空步骤重试用例）。
- **前端回归测试**（如后续一并发布前端）：`node frontend/tests/run_frontend_tests.mjs` **53 / 53 通过**。

---

## 四、合规部署方案（云服务器 `47.242.224.16`）

> **赛程提醒**：`12 月 20 日 23:59` 已截止提交，`12 月 21–23 日` 为线上初审期。为避免在已提交的 GitHub 分支上产生截稿后的新 commit 记录，**初审期间推荐优先采用「方案 A：仅同步后端文件热修」**；待 12 月 24 日公布入围或经 QQ 群管理员确认允许更新后，再执行「方案 B」。

### 方案 A：仅热修线上后端（不 push GitHub、不动 `latest-apk`，最稳妥）

1. **先在本地建独立分支保存当前工作区改动（不推送远端）**：
   ```powershell
   cd E:\hackmaster
   git checkout -b fix/hotfix-math-render
   git add backend/vision_service.py backend/test_review_math.py
   git commit -m "fix(backend): repair JSON LaTeX escapes and retry hollow/empty photo-solve steps"
   ```

2. **将修复后的 `backend/vision_service.py` 上传到服务器临时路径**：
   ```powershell
   scp E:\hackmaster\backend\vision_service.py root@47.242.224.16:/tmp/vision_service.py
   ```

3. **SSH 登录 `47.242.224.16` 备份原文件、覆盖并重启后端服务**：
   ```bash
   ssh root@47.242.224.16

   # 1. 备份当前运行中的 vision_service.py
   sudo cp /opt/calculus-gambit/current/backend/vision_service.py /opt/calculus-gambit/current/backend/vision_service.py.bak

   # 2. 替换文件并保持权限
   sudo cp /tmp/vision_service.py /opt/calculus-gambit/current/backend/vision_service.py
   sudo chown root:root /opt/calculus-gambit/current/backend/vision_service.py
   sudo chmod 644 /opt/calculus-gambit/current/backend/vision_service.py

   # 3. 语法校验
   /opt/calculus-gambit/current/.venv/bin/python -m py_compile /opt/calculus-gambit/current/backend/vision_service.py

   # 4. 重启服务并检查状态
   sudo systemctl restart calculus-gambit
   sudo systemctl status calculus-gambit --no-pager -l
   ```

4. **异常秒级回滚命令（如重启后接口异常）**：
   ```bash
   sudo mv /opt/calculus-gambit/current/backend/vision_service.py.bak /opt/calculus-gambit/current/backend/vision_service.py
   sudo systemctl restart calculus-gambit
   ```

### 方案 B：完整标准发布（经确认允许推送或决赛前迭代使用）

1. 将本地修改合并推送到目标分支（如需同步发新版 APK，commit 信息带 `[publish-apk]`）。
2. 在服务器上拉取最新代码并执行 `scripts/deploy/release.sh`（自动备份 SQLite、跑测试、健康检查及失败自动回滚）：
   ```bash
   cd <服务器仓库目录>
   git pull
   sudo bash scripts/deploy/release.sh <服务器仓库目录> HEAD
   ```

---

## 五、上线后 1 分钟自检清单

1. **服务存活检查**（在服务器上执行）：
   ```bash
   curl -fsS --max-time 3 127.0.0.1:8000/api/health
   ```
   确认返回正常 JSON，无 5xx 错误；如有异常立刻查看日志：
   ```bash
   sudo journalctl -u calculus-gambit -n 50 --no-pager
   ```
2. **手机真机拍题复测**：
   - 使用原报错题目（变上限积分无穷小证明题）重新拍题；
   - 确认返回 **2~6 步完整推导过程**（不再出现 `1 / 1 步` 循环论证）；
   - 确认独立公式框里的 `\frac`、`\tan`、`\beta`、`\to` 完整渲染、无乱码或截断报错。
