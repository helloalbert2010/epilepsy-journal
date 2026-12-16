import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <Link className="privacy-back" href="/">返回我的健康轨迹</Link>
      <h1>隐私与数据处理说明</h1>
      <p className="privacy-updated">原型说明 · 2026 年 12 月 14 日更新</p>

      <section>
        <h2>记录保存在哪里</h2>
        <p>事件、图片附件、AI 对话和外观设置保存在当前浏览器的本地存储中。清除浏览器站点数据会移除这些内容。当前版本没有账号系统，也没有把记录同步到 Supabase。仓库中的 Supabase 数据库迁移仅为后续接入预留。</p>
      </section>

      <section>
        <h2>AI 功能会发送什么</h2>
        <ul>
          <li>语音转写会把你主动录制的音频发送给智谱 AI。</li>
          <li>图片识别会把你主动选择的图片发送给智谱 AI。</li>
          <li>记录整理会把描述文字、图片识别文字和补充答复发送给 DeepSeek。</li>
          <li>复诊回顾会把你的问题、对话上下文和所选记录的结构化内容发送给 DeepSeek。</li>
        </ul>
        <p>这些请求经应用服务器转发到模型服务。模型服务商对请求内容的处理、存储期限和处理地点受其当时适用的条款约束。本原型没有独立核验或控制服务商的保留期限和处理地区。</p>
      </section>

      <section>
        <h2>你的控制方式</h2>
        <p>使用 AI 前会请求单独授权。你可以拒绝并手动填写，或在设置中撤回授权。历史记录页可以导出本人记录、图片原件和 AI 对话，也可以删除单条记录或全部本人记录及对话。预置示例不会导出或随本人记录一起删除。</p>
      </section>

      <section className="privacy-prototype-notice">
        <h2>试用范围</h2>
        <p>这是技术原型。运营主体、隐私联系渠道、模型服务商的数据处理地区与保留期限尚待项目方确认和补全。在这些信息核实并发布前，请勿输入可识别的真实患者信息。</p>
      </section>
    </main>
  );
}
