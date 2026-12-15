# 发作日记（安卓 APK 版）

本项目在原 Next.js 16 + React 19 应用（https://github.com/helloalbert2010/epilepsy-journal）基础上，补充了 `android/` 打包工程，用于产出可安装在安卓手机上的 APK。APK 完全离线运行，不访问任何外部服务。

## 架构

- `src/`、`package.json` 等保持原项目结构与逻辑不变。
- `android/` 是新增的打包工程：原生 WebView 壳（WebViewAssetLoader 以 `https://appassets.androidplatform.net/` 域提供 `assets/web/` 静态资源，属安全上下文，录音/IndexedDB 逻辑原样可用）。
- 三个模型接口（`/api/analyze`、`/api/chat`、`/api/media`）在 APK 内由 `MainActivity.apiNotConfigured()` 本地应答 503（与 Web 端无密钥时的行为一致），页面按原有错误文案降级——文字记录、手动填写、历史与统计照常使用。

## 打包（开发者）

1. 准备 JDK 17 与 Android SDK（platform 34、build-tools 34.0.0），在 `android/local.properties` 写入 `sdk.dir`（Windows 下路径用 `sdk.dir=C\:/path/to/sdk` 转义）。
2. 顶层执行 `NEXT_PUBLIC_STATIC_EXPORT=1 npm run build`，再执行 `node scripts/export-static.mjs` 导出 WebView 所需静态文件到 `android/app/src/main/assets/web/`。
3. 生成签名密钥（一次性，文件不入库）：
   `keytool -genkeypair -keystore android/keystore/epilepsy-journal.keystore -alias journal -keyalg RSA -keysize 2048 -validity 10950`
   口令与 `android/app/build.gradle` 中 `signingConfigs.release` 保持一致，或自行调整。
4. 在 `android/` 下用 Gradle wrapper 构建：`sh gradlew assembleRelease`。产物位于 `android/app/build/outputs/apk/release/app-release.apk`。
5. 检验：`apksigner verify --print-certs app-release.apk`。

## 移动端适配说明

- 入口 Activity 加载 `https://appassets.androidplatform.net/` 下的本地静态资源（该域名是 WebViewAssetLoader 唯一识别的保留域名，不可改成其他地址，否则会落到真实 DNS 解析并报 `net::ERR_NAME_NOT_RESOLVED`）；应用内 `fetch("/api/…")` 相对路径被 `shouldInterceptRequest` 拦截并本地应答，业务代码零改动。
- 录音功能需要 WebView 端 `getUserMedia`：应用声明 `RECORD_AUDIO` 并在启动时请求权限，WebView 的 `onPermissionRequest` 同步授予。
- 照片选择沿用 `<input type="file" accept="image/*">`（`onShowFileChooser` 走系统选择器，支持多选），无需存储权限。
- 深浅色状态栏样式随系统（`values` / `values-night`）。
