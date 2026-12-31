<p align="center">
  <img src="./assets/cgg/t3-cgg-192.png" width="84" height="84" alt="T3-cgg logo" />
</p>

<h1 align="center">T3-cgg</h1>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
  &nbsp;|&nbsp;
  <a href="https://github.com/xiaoliu-dev/T3-cgg/releases/latest"><strong>下载安装包</strong></a> ·
  <a href="https://github.com/xiaoliu-dev/T3-cgg/releases">版本记录</a> ·
  <a href="CHANGELOG.md">更新日志</a> ·
  <a href="https://github.com/xiaoliu-dev/T3-cgg/actions/workflows/custom-release.yml">构建记录</a>
</p>

<p align="center">
  面向 <strong>Claude · GPT · Gemini</strong>（CGG）多模型工作流的开源桌面定制版，基于 <a href="https://github.com/pingdotgg/t3code">T3 Code</a> 与 <a href="https://github.com/FTLLOVE/T3-ClaudeCode">T3-ClaudeCode</a> 构建，支持浅色 / 暗色双主题。保留全部项目、终端、Worktree 与代码审阅能力，并重构了输入框排版、流动星尘推理等级滑块、四项毛玻璃指标卡与全屏用量统计大盘。
</p>

---

## 核心特性

### 1. 冰霜棱镜输入框与实时思考流光
- **三区紧凑排布**：输入框内部改为两行结构，上行为全宽输入区，下行为"左侧 `+` 附件与胶囊模型选择 | 中右四项彩色指标胶囊 | 右侧权限模式与发送/停止"。
- **冰霜纹理与棱镜高光**：内置 0fps 静态冰霜纹理层与顶部棱镜高光条，自动适配浅色与暗色主题。
- **WebGL 思考流光与点阵波纹**：发送消息及模型处理期间，输入框上方会展开流动彩虹极光与透视点阵波纹，卡片边缘伴随流光环绕；空闲或切到后台时自动 0fps 休眠（不支持 WebGL 时自动回退到 Canvas 2D）。

### 2. 选模型弹窗与流动星尘推理等级滑块
- 保留全部现有服务商、模型搜索、筛选、收藏与快捷接入能力。
- 弹窗底部集成 28px 物理缓动推理等级滑块：拖动实时跟手，滑过 1/3 触发磁吸切档，松手或点选平滑减速落位；光条内含 22 颗流动星尘粒子与循环扫光动画，亮度与流速随推理等级实时变化。
- 滑块下方提供 **查看用量** 快捷入口，一键进入统计页。

### 3. 四项毛玻璃悬停详情卡与全屏用量大盘
输入框底部固定展示四项彩色指标胶囊，鼠标悬停 220ms 自动弹出对应色调的毛玻璃详情卡，胶囊间滑动无缝切换，点击可固定卡片：

| 指标项 | 卡片展示内容 |
| --- | --- |
| **Token 与吞吐速率** | 当前模型徽章、平均吞吐 (`tok/s`)、本会话总 Token、最近速率、首字延迟 (`TTFT`)、全屏大盘入口 |
| **缓存命中与子代理分摊** | 缓存健康标签、命中率大字与进度条、缓存读取 / 未缓存输入、主会话与子代理分摊明细、缓存异常日志入口 |
| **上下文窗口构成** | 当前占用百分比、已用 / 上限与剩余空间、分段构成彩条与明细、高占用时一键 `/compact` |
| **五小时与周配额** | 自动聚合本地服务商与 Hub 配额，按 `Gemini Models` / `Claude and GPT models` 等池分标签展示 `5 小时额度` 与 `7 天周额度`，支持点击切换底部显示窗口、实时刷新倒计时 (`ETA`) 与手动刷新 |

- 会话顶栏提供 **用量统计大盘** 按钮，可进入全屏光学统计视图，查看 53 周热力图、24 小时主/子代理分时柱图、缓存异常记录与各模型吞吐统计。

### 4. 统一紧凑执行步骤卡片
- 将同一轮对话里连续的工具横条合并为单个圆角步骤卡片（显示耗时与步骤进度），历史轮次自动收起为单行，按需展开查看每一步的命令、文件和原始输出。
- 上述视觉与可观测模块均可在 **设置 → 光学外观 (Optical Studio)** 中逐项独立开关。

### 5. 完整保留 T3 Code / T3-ClaudeCode 能力
- 支持 Antigravity、Claude Code、Codex、OpenCode、Cursor、DeepSeek 及任意 ACP Agent。
- 保留规划 / 确认 / 自动执行模式 (`Shift+Tab` 切换)、对话视图切换 (`Ctrl+O`)、仅下次详细回复、长回复独立阅读器、Git 变更与单文件 Diff、多智能体 `/swarm` 进度追踪与中英文双语界面。

---

## 下载与安装

前往 [Releases](https://github.com/xiaoliu-dev/T3-cgg/releases/latest) 下载最新版本安装包，并核对同版本 `SHA256SUMS.txt`：

| 平台 | 文件名 | 安装说明 |
| --- | --- | --- |
| Windows x64 | `T3-cgg-<version>-win-x64.exe` | 双击安装，使用原生 Windows 后端。如已安装旧版 T3 Code，可直接覆盖安装并保留本机 `.t3` 聊天记录与登录状态 |
| macOS / Linux | 源码自行构建 | 见下方本地构建说明 |

**校验安装包示例（PowerShell）：**

```powershell
Get-FileHash -Algorithm SHA256 .\T3-cgg-<version>-win-x64.exe
```

**注意事项：**
- 安装包未做商业代码签名，Windows SmartScreen 首次运行可能弹窗提示，请核对 SHA-256 后按需放行。
- 安装包不包含任何个人账号、密钥或聊天记录；首次使用需自行安装并登录对应 AI CLI / 服务商。
- 从旧版 `T3 Code (Beta)` 覆盖切换时，建议先完全退出旧进程并备份 `%USERPROFILE%\.t3`，若开始菜单或桌面残留旧的 `T3 Code (Beta).lnk` 快捷方式请一并删除，避免任务栏图标缓存冲突。

---

## 从源码构建

项目使用 Node.js 26 与 pnpm 12（详见 [package.json](package.json)），环境准备见 [开发指南](docs/operations/development.md)。

### Windows x64

需要 Python 3、Rust (`x86_64-pc-windows-msvc`)、Visual Studio C++ 构建工具与 Windows SDK：

```powershell
pnpm install --frozen-lockfile
$env:VITE_T3_LOCAL_CUSTOM = "1"
pnpm run dist:desktop:win:x64
```

### macOS (Apple Silicon)

```sh
pnpm install --frozen-lockfile
VITE_T3_LOCAL_CUSTOM=1 pnpm run dist:desktop:dmg:arm64
```

### 自动发布工作流

仓库配置了 GitHub Actions 工作流（[.github/workflows/custom-release.yml](.github/workflows/custom-release.yml)），可在 `main` 推送或手动触发时自动运行单元测试、编译 Windows x64 安装包、执行安装与启动冒烟校验，并生成附带 `SHA256SUMS.txt` 的 GitHub Release。

---

## 致谢与许可

- 上游项目：[pingdotgg/t3code](https://github.com/pingdotgg/t3code)（MIT）与 [FTLLOVE/T3-ClaudeCode](https://github.com/FTLLOVE/T3-ClaudeCode)（MIT）
- 界面与交互灵感参考：[antigravity-prism-viewer](https://github.com/Andrew-liu/antigravity-prism-viewer)（本仓库内所有前端组件、WebGL 着色器与后端遥测模块均为 TypeScript / React 独立实现）
- 开源协议：[MIT License](LICENSE)

[上游 T3 Code 说明](UPSTREAM.md) · [用户文档](docs/README.md) · [更新日志](CHANGELOG.md)
