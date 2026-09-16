'use client';

import { useRef, useState } from 'react';

export function ReceiptDownload({
  date,
  receiptNo,
  targetId = 'sample-receipt',
}: {
  date: string;
  receiptNo: number;
  targetId?: string;
}) {
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'error'>(
    'idle',
  );
  const busy = useRef(false);
  async function download() {
    if (busy.current) return;
    busy.current = true;
    setState('saving');
    let host: HTMLDivElement | undefined;
    try {
      const source = document.getElementById(targetId);
      if (!source) throw new Error('Receipt not found');
      await document.fonts.ready;
      const { toBlob } = await import('html-to-image');
      // A fixed export width keeps downloads identical on desktop and mobile.
      // Expand only the clone, preserving the visible receipt's disclosure state.
      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText =
        'position:fixed;left:-10000px;top:0;width:420px;pointer-events:none;';
      const clone = source.cloneNode(true) as HTMLElement;
      clone.removeAttribute('id');
      clone
        .querySelectorAll('[id]')
        .forEach((node) => node.removeAttribute('id'));
      clone.querySelectorAll('details').forEach((node) => {
        node.open = true;
      });
      clone
        .querySelectorAll('[data-export-exclude]')
        .forEach((node) => node.remove());
      clone.style.cssText +=
        ';width:420px;max-width:none;margin:0;padding:36px 32px 32px;text-align:left;box-shadow:none;';
      host.appendChild(clone);
      document.body.appendChild(host);
      const blob = await toBlob(clone, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: false,
      });
      if (!blob) throw new Error('Empty image');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `scroll-receipt-${date.replace(/[^0-9-]/g, '')}-${receiptNo}.png`;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setState('done');
    } catch {
      setState('error');
    } finally {
      host?.remove();
      busy.current = false;
      setState((previous) => (previous === 'saving' ? 'idle' : previous));
    }
  }
  return (
    <div className="receipt-download">
      <button
        type="button"
        className="button primary"
        onClick={download}
        disabled={state === 'saving'}
        aria-busy={state === 'saving'}
      >
        {state === 'saving' ? '이미지 만드는 중…' : '영수증 PNG 다운로드 ↓'}
      </button>
      <p className="muted small" role="status">
        {state === 'error'
          ? '이미지를 저장하지 못했어요. 다시 시도해 주세요.'
          : state === 'done'
            ? 'PNG 다운로드를 요청했어요. 다운로드 목록을 확인해 주세요.'
            : '영수증 카드만 저장돼요. 채널 발견 내역도 포함됩니다.'}
      </p>
    </div>
  );
}
