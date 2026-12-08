# Prism Pet & Motion (`agy-powertools-mods-prism-motion`)

> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi), licensed under [GPL-3.0](./LICENSE). Upstream component notices are preserved in [`NOTICE`](./NOTICE) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

面向个人使用的极简 Antigravity 本地插件：从 Obsidian Prism 精简提炼出**像素桌宠**、**对话动效**、**星尘思考强度滑条**与**对话右键 `/btw` 菜单**四大体验，彻底移除所有「界面材质」/主题换肤/字体覆写，并与 [`agy-powertools`](https://github.com/jadama13/agy-powertools) 无冲突共存。

## 保留的核心功能

1. **像素桌宠（Ch10 + Ch10.5，关闭态 `0 B`）**
   - 4 只主宠（螃蟹 / 紫猫含彩虹披风彩蛋 / 白龙 / 蓝鲸）+ 3 只迷你蟹、拖拽/堆叠/抛投物理、11 种昼夜栖息道具与 3 层环境光
   - 跨窗格「翻身潜入 → 弹性蹦出」跃迁动画、冬日装饰彩蛋
   - 桌宠羁绊等级（Lv.1–5）与 18 项互动图鉴弹窗
2. **对话动效（Ch1）**
   - 4 档阻尼弹簧物理引擎（`motion-engine.js`）
   - `CSS.highlights` 5 阶墨水渐显流式输出、发送升空/消息气泡弹簧、思考星芒、会话切换动效（`stream-choreography.js`）
   - WebGL2 底部反应光晕（`conv-aura.js`，含空闲 `0fps` 休眠）与主页/对话点击水波纹（`home-ripple-host.js` + `ripple-core.js`）
3. **纯粹星尘思考强度滑条（Ch14，关闭态 `0 B`）**
   - 模型菜单内星尘思考强度滑条 + 跨模型推理档位记忆（去掉 WebGL2 切面水晶条与模型图标覆写）
4. **对话右键 `/btw` 菜单（Ch16，关闭态 `0 B`）**
   - 对话正文/选区右键呼出 `/btw` 侧边追问与 `/plan`、`/compact`、`/learn`、`/grill-me` 快捷操作
5. **右上角极简设置入口**
   - 固定在右上角标题栏旁的小图标按钮（与 `agy-powertools` 标题栏按钮并排不遮挡），亦支持 `Option+Shift+M` 快捷键打开

## 与 `agy-powertools` 共存设计

- 安装在独立伴生目录 `~/.gemini/config/plugins/agy-powertools-mods-prism-motion/`，不触碰 `agy-powertools/` 或 `[data-agy-management-page]`。
- 自动检测 `agy-powertools`：存在时守护进程进入**被动 CDP 挂载模式**（跳过重复桌面启动器与重启弹窗），共享 Powertools 维护的 `--remote-debugging-port=0`。
- 右键菜单自动避让 Powertools 的 `file://` 文件链接、图片、侧栏与弹窗菜单。
- 桌宠自动侦测 Powertools 输入框顶栏（如 Git 分支栏）并抬升站立高度。
- 所有自建 DOM 根节点均标记 `translate="no"`，不被 Powertools `native-i18n.js` 误译。
- 零「界面材质」/背景/磨砂覆写，纯继承宿主与 Powertools 原生 CSS 主题变量。

## macOS 安装与使用（需 Node.js >= 22）

### 方式 A：使用便携安装包 `.zip`
解压 `agy-powertools-mods-prism-motion-v1.0.0-macos.zip` 后：
- **安装**：双击 `Install.command`（或在终端运行 `./install.sh`）
- **自检**：双击 `Status.command`（或运行 `./status.sh`）
- **卸载**：双击 `Uninstall.command`（或运行 `./uninstall.sh`）

> 若浏览器下载触发 macOS 隔离提示，在解压目录执行一次 `xattr -dr com.apple.quarantine .` 后即可直接双击。

### 方式 B：从源码目录安装 / 开发热重载
```bash
npm run install:plugin   # 部署到本地插件目录并启动后台守护进程
npm run status:plugin    # 检查状态与 Powertools 共存模式
npm run watch            # 开发期实时热重载
npm run remove           # 从当前窗口移除注入并停止守护进程
npm run build:portable   # 重新打包 macOS 便携安装 .zip
```
