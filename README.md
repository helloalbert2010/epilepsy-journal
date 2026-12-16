# 我的健康轨迹

本仓库对应的 iHOSA 2027 AI For Good 项目提交标题为 “Seizure Journal for Follow-Up Visits”。在线原型在界面中使用品牌名“我的健康轨迹（EpilepsyCare）”。

患者可以用文字、录音和图片记录发作或身体不适。核对后保存到事件记录，复诊时可用同一浏览器打开记录或回顾历史。

## 在线体验

**[打开我的健康轨迹（EpilepsyCare）](https://epilepsy-journal.top/)**。网页版可直接在浏览器打开，无需注册或安装。

1. 在首页点击「开始记录」，输入一段虚构的事件描述。
2. 选择「手动填写」或「整理这段记录」，核对内容后点击「保存事件」。
3. 打开「历史记录」，查看刚保存的记录和预置示例。也可在「复诊回顾」选择示例问题并发送。

手动记录、历史浏览和统计可直接体验。使用 AI 前会显示数据处理说明并征求同意，评审请使用虚构资料。记录保存在当前浏览器，换浏览器或访问其他域名时无法读取这份本地记录。

## 本地运行

1. 安装 Node.js 24。
2. 执行 `npm ci`。
3. 如需启用模型功能，参照 `.env.example` 在 `.env.local` 中填写 `GLM_API_KEY` 和 `DEEPSEEK_API_KEY`。
4. 执行 `npm run dev`，访问 [本地站点](http://localhost:3000)。录音需要浏览器麦克风权限，支持 localhost 和 HTTPS。

执行 `npm run build` 检查生产构建，`npm run start` 启动生产服务。未配置模型密钥时，文字记录、手动填写、保存、历史记录与统计仍可用；语音转写、图片识别、AI 整理和模型问答会提示服务未配置。

## AI 与数据存储

- GLM-5.4 描述图片，GLM-ASR-2512 转写录音，DeepSeek V4 Flash 整理记录、追问及理解历史查询。
- 事件和图片原件保存在当前浏览器的 IndexedDB，会话历史保存在当前浏览器。首次使用 AI 前会说明数据类型和服务商并请求授权；相关文字、录音或图片经应用服务器发送到模型服务。服务商的数据处理、保留期限和地区以其条款为准。
- 历史页支持导出本人记录、图片原件和 AI 对话，也支持删除单条记录或全部本人记录及对话。导出文件包含健康信息，请妥善保管。
- API 校验同源、请求大小并实施进程内频率限制。进程内限流不会跨 Vercel Serverless 实例共享，正式运营前仍需配置共享额度或平台级防滥用控制。
- 日记预置一年的虚构示例记录，示例与本人新记录区分显示。历史概览和频率统计按记录数据计算。
- `/privacy` 提供原型阶段的数据处理说明，具体运营主体、服务商处理地区和保留期限仍需项目方核实。

## 安卓 APK

### 直接安装

仓库提供 Android 安装包 `dist/epilepsy-journal.apk`（Android 7.0 及以上）。版本、对应代码提交和 SHA-256 见 [APK_README.md](APK_README.md)。

APK 页面与静态资源打包在安装包内，不访问外部服务。文字记录、手动填写、核对保存、历史记录和统计可用；录音、图片识别和 AI 整理需要模型服务，在 APK 中不可用，页面会给出提示。

### 本地构建

`android/` 为 WebView 壳工程，页面与静态资源由 `scripts/export-static.mjs` 导出到 APK 内。

构建需要 JDK 17 与 Android SDK platform 34 / build-tools 34：

1. `NEXT_PUBLIC_STATIC_EXPORT=1 npm run build`（Windows PowerShell：`$env:NEXT_PUBLIC_STATIC_EXPORT="1"; npm run build`）
2. `node scripts/export-static.mjs`
3. `cd android && ./gradlew assembleRelease`
4. 产物位于 `android/app/build/outputs/apk/release/app-release.apk`。复制为 `dist/epilepsy-journal.apk`，并更新 `APK_README.md` 中的版本、提交和校验值。

`android/local.properties`（SDK 路径）与签名密钥不入库，按 `APK_README.md` 配置。

## Vercel

Vercel 项目 `epilepsy-journal` 从仓库根目录构建，`vercel.json` 指定 Next.js 框架，生产分支为 `main`。在 Vercel Environment Variables 中配置 `GLM_API_KEY` 和 `DEEPSEEK_API_KEY`，需要时可覆写 `.env.example` 中的模型名。网页版使用[正式域名](https://epilepsy-journal.top/)，也可通过 [Vercel 备用地址](https://epilepsy-journal.vercel.app/)访问。

## 协作开发与发布

1. 克隆本仓库，从最新的 `main` 创建开发分支。Codex 使用 `codex/` 作为分支前缀。
2. 提交前运行 `npm run build`，并在浏览器检查涉及的页面或操作。提交更改、推送分支并创建 Pull Request。
3. Pull Request 审阅并合并到 `main` 后，Vercel 会创建 Production 部署。
4. 确认对应部署显示 `Ready`，并打开正式域名验证受影响页面。交付时附上 PR 或提交、正式站链接和验证结果。

API 密钥存放于本地 `.env.local` 或 Vercel 环境变量。协作开发和演示请使用项目中的虚构数据。

## Supabase 预留

`supabase/migrations` 提供事件表、私人图片存储、患者授权读者和行级访问控制。当前浏览器原型通过 `src/lib/event-store.ts` 存取事件及附件，尚未接入 Supabase 云端同步。后续接入需要 Supabase 项目、登录流程和授权界面。
