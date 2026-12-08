# 发作日记

患者可以用文字、录音和图片记录发作或身体不适。核对后保存到事件记录，复诊时可用同一浏览器打开卡片或通过 AI 助手查询历史。

## 本地运行

1. 安装 Node.js 24。
2. 执行 `npm ci`。
3. 参照 `.env.example` 在 `.env.local` 中填写 `GLM_API_KEY` 和 `DEEPSEEK_API_KEY`。
4. 执行 `npm run dev`，访问 [本地站点](http://localhost:3000)。录音需要浏览器麦克风权限，支持 localhost 和 HTTPS。

执行 `npm run build` 检查生产构建，`npm run start` 启动生产服务。

## AI 与存储

- GLM-5.4 描述图片。结束录音后，GLM-ASR-2512 自动转写并把文字填入事件描述。DeepSeek V4 Flash 整理、追问及理解历史查询。
- 事件和图片原件保存在当前浏览器的 IndexedDB，会话历史也存于当前浏览器。模型调用按页面提示发送相应内容。
- 日记预置一年的虚构示例记录，示例与新记录一并显示。历史页概览按已保存记录计算总数、各类数量与日期范围。
- 历史频率使用记录的事件日期、类别和时间范围计算。疑似发作和日期未知的事件在对应统计中单列或提示。聊天提供原始事件链接。患者与医生可在患者的浏览器里一起查看和提问。

## Vercel

使用 Next.js 框架预设，Root Directory 为仓库根目录。在 Vercel 项目的 Environment Variables 中添加 `GLM_API_KEY` 和 `DEEPSEEK_API_KEY`，有需要时可覆写 `.env.example` 里的模型名。正式站使用 Vercel 的 HTTPS 地址。

## 协作开发

1. 克隆本仓库，从最新的 `main` 创建自己的开发分支。Codex 使用 `codex/` 作为分支前缀。
2. 在分支上提交更改。提交前运行 `npm run build`，并在浏览器检查涉及的页面或操作。
3. 把分支推到 GitHub，开 Pull Request 供其他开发者审阅。正式部署以合并后的 `main` 为准。

API 密钥存放于本地 `.env.local` 或 Vercel 的环境变量。协作开发和演示使用项目中的虚构数据。

## Supabase 预留

`supabase/migrations` 提供事件表、私人图片存储、患者授权读者和行级访问控制。浏览器原型通过 `src/lib/event-store.ts` 存取事件及附件。接入时可在这一层替换存储，同时为历史问答添加经过授权的服务端事件查询。上线云端同步需要一个 Supabase 项目、登录流程和授权界面。
