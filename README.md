# 发作日记

患者可以用文字、录音和图片记录发作或身体不适。核对后保存到事件记录，复诊时可用同一浏览器打开卡片或通过 AI 助手查询历史。

## 本地运行（无需任何 API 密钥）

1. 安装 Node.js（建议 20+；仓库以 24.x 开发，engines 字段仅作提示）。
2. 执行 `npm install`。
3. 直接执行 `npm run dev`，访问 [本地站点](http://localhost:3000)。录音需要浏览器麦克风权限（localhost 天生满足安全上下文）。
4. 生产模式：`npm run build` 后 `npm run start`，同样无需密钥。

本地/无密钥时的功能表现（均为既有代码路径，非新增功能）：

- 文字记录、手动填写、核对保存、历史记录（含预置示例数据）、统计概览、对话历史管理全部可用，数据保存在当前浏览器的 IndexedDB/localStorage。
- 录音转文字、图片描述、AI 整理与问答需要模型服务；未配置密钥时接口返回 503 提示"尚未配置，请检查服务端环境变量"，页面上会显示对应的错误文案，不影响保存与查看。
- 聊天的统计类回答（次数、频率、时长、记录检索等）由服务端本地计算，不依赖模型也能正常返回。

## 可选：接入模型服务（本地 .env.local）

参照 `.env.example` 在 `.env.local` 中填写 `GLM_API_KEY` 和 `DEEPSEEK_API_KEY` 即可启用相应功能；不填写则按上文降级运行。

- GLM-5.4 描述图片。结束录音后，GLM-ASR-2512 自动转写并把文字填入事件描述。DeepSeek V4 Flash 整理、追问及理解历史查询。
- 事件和图片原件保存在当前浏览器的 IndexedDB，会话历史也存于当前浏览器。模型调用按页面提示发送相应内容。
- 日记预置一年的虚构示例记录，示例与新记录一并显示。历史页概览按已保存记录计算总数、各类数量与日期范围。
- 历史频率使用记录的事件日期、类别和时间范围计算。疑似发作和日期未知的事件在对应统计中单列或提示。聊天提供原始事件链接。患者与医生可在患者的浏览器里一起查看和提问。

## 安卓 APK（本地构建）

`android/` 为 WebView 壳工程：页面与静态资源打包在 APK 内（`scripts/export-static.mjs` 导出），三个模型接口在无密钥构建下返回本地 503 提示，不访问任何外部服务。

构建步骤（需要 JDK 17 与 Android SDK platform 34 / build-tools 34）：

1. `NEXT_PUBLIC_STATIC_EXPORT=1 npm run build`（Windows PowerShell：`$env:NEXT_PUBLIC_STATIC_EXPORT="1"; npm run build`）
2. `node scripts/export-static.mjs`
3. `cd android && ./gradlew assembleRelease`
4. 产物：`android/app/build/outputs/apk/release/app-release.apk`

> 注意：`android/local.properties`（SDK 路径）与签名密钥不入库，按 `APK_README.md` 自行生成。

## Supabase 预留

`supabase/migrations` 提供事件表、私人图片存储、患者授权读者和行级访问控制。浏览器原型通过 `src/lib/event-store.ts` 存取事件及附件。接入时可在这一层替换存储，同时为历史问答添加经过授权的服务端事件查询。上线云端同步需要一个 Supabase 项目、登录流程和授权界面。
