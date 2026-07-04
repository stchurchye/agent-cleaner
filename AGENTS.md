# AGENTS.md — agent-cleaner

## 仓概况

**本地 Skill 和项目管理台**  
Tauri + React + Rust 跨平台桌面应用，面向 Claude Code 用户提供：
- 项目本地自动扫描 & 分析（检测技术栈、启动命令、关键文件）
- Skill 库扫描 & 分类（支持来自 claude/hermes/codex 目录的独立 Skill）
- 一站式项目/Skill 管理界面，集成 Claude Code 快速启动

---

## 架构 & 关键模块

### 前端 (React + TypeScript)
- **入口**: `/src/main.tsx` → `/src/App.tsx`（全局状态管理、路由）
- **页面** (`/src/routes`)：
  - `ProjectLibraryPage.tsx` — 项目库列表
  - `SkillsLibraryPage.tsx` — Skill 库列表
  - `SettingsPage.tsx` — 配置（扫描根目录、偏好设置）
- **核心组件** (`/src/components`)：
  - `ProjectEntryDialog.tsx` — 新增项目（本地路径 / Git Clone）
  - `ProjectDetailDialog.tsx` — 项目详情卡片
  - `SkillLaunchDialog.tsx` — Skill 启动向导
  - `SkillCopyDialog.tsx` — Skill 复制到目标项目
- **服务** (`/src/services/projectActions.ts`)：IPC 桥接 Tauri 命令

### 后端 (Rust + Tauri)
- **入口**: `/src-tauri/src/lib.rs`（Tauri App Builder + 命令导出）
- **核心命令模块** (`/src-tauri/src/commands/`)：
  - `project_scan.rs` — 目录遍历发现项目（4 层深度限制 DISCOVERY_MAX_DEPTH、最多 300 项 DISCOVERY_MAX_RESULTS）
  - `project_analysis.rs` — 启发式分析：技术栈检测、启动命令推导
  - `skill_scan.rs` — Skill 元数据扫描、使用统计、翻译缓存
  - `project_actions.rs` — 文件系统操作（打开文件夹、Clone、启动终端/Claude Code）
  - `storage.rs` — SQLite 本地存储（项目、Skill、活动日志、设置、翻译）

### 数据模型 (`/src/types/`)
- `ProjectCardData` — 项目卡片（技术栈、关键目录、启动推测、分析状态）
- `SkillCardData` — Skill 卡片（名称、来源目录、用法、本地翻译）
- `AnalysisStatus` — 'pending' | 'running' | 'ready' | 'failed' | 'stale'

### 构建链路
```
npm run dev         → Vite 启动 React（端口 1420）+ 同时启动 Tauri 开发服务
npm run build       → tsc + vite build（前端） + cargo build（Rust 后端）
tauri build         → 打包跨平台 app（macOS .dmg、Windows .msi、Linux .AppImage）
```

---

## 常用命令

```bash
# 安装依赖（前端 + Rust）
npm install

# 开发模式：启动 Vite 热重载 + Tauri 窗口
npm run dev

# 构建（编译 TS + 打包前端 + 编译 Rust）
npm run build

# 预览构建产物
npm run preview

# Tauri 相关操作（需自行安装 Rust + cargo）
npm run tauri dev       # 开发
npm run tauri build     # 跨平台打包
```

---

## ⚠️ 坑与不变式

### Tauri 开发环境
- **Rust 工具链必需**：需安装 Rust 1.70+、cargo。首次构建会下载依赖（缓慢）。
- **前端热重载**：`npm run dev` 时，改动前端代码 Vite 自动刷新，改动 Rust 代码需要重启 Tauri 窗口。

### 项目扫描限制
- 发现项目深度限制为 4 层（`DISCOVERY_MAX_DEPTH`），最多返回 300 个项目（`DISCOVERY_MAX_RESULTS`）。
- 超大目录树扫描时会早停，需手动调整这两个常数（in `/src-tauri/src/commands/project_scan.rs`）。

### Skill 翻译缓存
- Skill 描述的中文翻译存储在 SQLite，以 Skill 名称为 key。
- 同一 Skill 名称若分别出现在 claude/hermes/codex 多个目录，视为独立 Skill（不合并）。
- 翻译结果跨来源共享：改一个来源的翻译，其他来源同名 Skill 也会改变（这是设计）。

### 数据本地化
- 项目卡片、活动日志、设置、Skill 缓存均持久化到 SQLite（路径可在 storage.rs 查看）。
- 清除 SQLite 文件会重置所有管理数据（不影响源码项目本身）。

### 跨平台路径
- 命令中路径使用 POSIX 风格（`/`）且需手动转义（`shellQuote()` 函数）。
- Windows 路径需特殊处理，测试前请确认跨平台兼容性。

---

## ⚠️ 安全约束

### 没有检测到的约束
- 代码不涉及密钥管理、网络通信、外部 API；.env 与 SQLite 仅在本地使用。
- Tauri 沙箱已启用（`security.csp: null` — 开发阶段，生产应严格化）。

### 建议
- **发布前**：review `/src-tauri/tauri.conf.json` 的 `security.csp`，启用内容安全策略。
- **本地数据**：SQLite 数据库不做加密，放在敏感目录需额外保护。

---

## 开发者笔记

- 语言：中文优先（UI、错误消息、注释皆为中文）
- 编码标准：TypeScript strict mode、Rust 2021 edition
- 更新日志：初始化后，第一次 feature 提交为"工坊手册皮肤 + 技能/项目流程完善"
