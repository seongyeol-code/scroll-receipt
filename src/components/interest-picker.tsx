'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface PickableCategory {
  slug: string;
  name_ko: string;
  emoji: string | null;
}

/** 권장 개수. 강제하지는 않는다 — 사용자의 관심사는 사용자가 안다. */
const SUGGESTED_MIN = 3;

export function InterestPicker({
  categories,
  initial,
  nextHref,
}: {
  categories: PickableCategory[];
  initial: string[];
  nextHref: string;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function toggle(slug: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  async function save() {
    if (picked.size === 0 || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/profile/interests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slugs: [...picked] }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? '저장에 실패했어요');
      router.push(nextHref);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '저장에 실패했어요');
      setSaving(false);
    }
  }

  return (
    <>
      <div className="chip-grid">
        {categories.map((category) => {
          const on = picked.has(category.slug);
          return (
            <button
              key={category.slug}
              type="button"
              className={on ? 'chip on' : 'chip'}
              aria-pressed={on}
              onClick={() => toggle(category.slug)}
            >
              <span aria-hidden="true">{category.emoji ?? '•'}</span> {category.name_ko}
            </button>
          );
        })}
      </div>

      <p className="muted small" role="status">
        {picked.size === 0
          ? `관심 있는 주제를 골라주세요 (${SUGGESTED_MIN}개 이상 권장)`
          : `${picked.size}개 선택됨`}
      </p>

      {error && (
        <p className="small" role="alert" style={{ color: '#b3261e' }}>
          {error}
        </p>
      )}

      <button
        type="button"
        className="button primary"
        onClick={save}
        disabled={picked.size === 0 || saving}
      >
        {saving ? '저장 중…' : '저장하고 계속하기 →'}
      </button>
    </>
  );
}
