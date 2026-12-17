"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const CONSENT_KEY = "epilepsy-journal.ai-processing-consent.v1";

interface AiConsentContextValue {
  requestConsent: () => Promise<boolean>;
  revokeConsent: () => void;
  hasConsent: () => boolean;
}

const AiConsentContext = createContext<AiConsentContextValue | null>(null);

export function AiConsentProvider({ children }: { children: ReactNode }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);

  useEffect(() => {
    if (dialogOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [dialogOpen]);

  const hasConsent = useCallback(() => {
    try {
      const value = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? "null") as { version?: number } | null;
      return value?.version === 1;
    } catch {
      return false;
    }
  }, []);

  const requestConsent = useCallback(() => {
    if (hasConsent()) {
      return Promise.resolve(true);
    }
    if (pending.current) return Promise.resolve(false);

    setDialogOpen(true);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
    });
  }, [hasConsent]);

  const finish = useCallback((accepted: boolean) => {
    if (accepted) {
      try {
        localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: 1, acceptedAt: new Date().toISOString() }));
      } catch {
        // Without a locally stored choice, the request stays blocked.
      }
    }
    setDialogOpen(false);
    pending.current?.(accepted && hasConsent());
    pending.current = null;
  }, [hasConsent]);

  const revokeConsent = useCallback(() => {
    try {
      localStorage.removeItem(CONSENT_KEY);
    } catch {
      // Consent is checked again before every model request.
    }
  }, []);

  return (
    <AiConsentContext.Provider value={{ requestConsent, revokeConsent, hasConsent }}>
      {children}
      <dialog ref={dialog} className="modal-surface ai-consent-dialog" aria-labelledby="ai-consent-title"
        onCancel={(event) => { event.preventDefault(); finish(false); }}>
        <h2 id="ai-consent-title">使用 AI 整理记录</h2>
        <p>你的健康记录保存在当前浏览器。使用以下功能前，请了解哪些内容会发送到服务商。</p>
        <ul>
          <li>语音转写和图片识别会将你主动选择的录音或图片发送给智谱 AI。</li>
          <li>记录整理、补充问题和复诊回顾会将相关文字及你选中的记录发送给 DeepSeek。</li>
          <li>服务商会按各自的隐私条款处理收到的内容。本应用不会将记录写入服务器数据库，但服务平台的日志与请求保留规则需以其条款为准。</li>
        </ul>
        <p>你可以拒绝并继续手动记录，也可以稍后在设置中撤回授权。撤回后，AI 功能会在再次授权前暂停。</p>
        <p><a href="/privacy" target="_blank" rel="noreferrer">查看数据处理说明</a></p>
        <div className="ai-consent-actions">
          <button type="button" className="secondary-action" onClick={() => finish(false)}>暂不使用 AI</button>
          <button type="button" className="primary-action" onClick={() => finish(true)}>同意并继续</button>
        </div>
      </dialog>
    </AiConsentContext.Provider>
  );
}

export function useAiConsent() {
  const context = useContext(AiConsentContext);
  if (!context) throw new Error("useAiConsent must be used inside AiConsentProvider");
  return context;
}
