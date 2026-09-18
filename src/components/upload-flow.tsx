'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { unzipSync, strFromU8 } from 'fflate';
import {
  parseWatchHistory,
  pickWatchHistory,
  looksLikeWatchHistoryPath,
  type ParsedView,
} from '@/lib/takeout/parse';
import { receiptDateFor } from '@/lib/receipt/computeStats';

/**
 * Takeout 업로드.
 *
 * 파싱은 전부 브라우저에서 한다. 시청기록 JSON 은 1만 건이 넘는데,
 * 서버로 보내는 것은 사용자가 고른 하루치(보통 100건 안팎)뿐이다.
 * 전송량 문제이기도 하지만, 사용자의 전체 시청 이력이 서버로 넘어가지
 * 않는다는 점이 더 중요하다.
 */

/** 한 번에 보낼 수 있는 상한. 서버도 같은 값으로 막는다. */
const MAX_VIEWS = 500;
/** analyze-batch 의 배치 크기. 서버 상한과 같아야 한다. */
const BATCH = 20;
/** 브라우저에서 동기 압축 해제를 시도할 최대 크기. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

type Phase = 'idle' | 'reading' | 'picking' | 'working' | 'error';

interface DayGroup {
  date: string;
  views: ParsedView[];
}

function readAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}

/**
 * 분류 예상 시간. 실측 기준 20편 배치 하나에 약 12초다.
 *
 * 이미 다른 사용자가 분석한 영상은 건너뛰므로 실제로는 이보다 빨리 끝난다.
 * 늦게 끝나는 것보다 일찍 끝나는 쪽으로 틀리는 편이 낫다.
 */
function estimateLabel(count: number): string {
  const seconds = Math.ceil(Math.min(count, MAX_VIEWS) / BATCH) * 12;
  if (seconds <= 20) return '10초 정도';
  if (seconds <= 45) return '30초 정도';
  if (seconds <= 90) return '1분 정도';
  return `${Math.round(seconds / 60)}분 정도`;
}

/** zip 또는 json 파일에서 시청기록 레코드 배열을 꺼낸다. */
function extractHistory(name: string, bytes: Uint8Array): unknown {
  if (!name.toLowerCase().endsWith('.zip')) {
    return JSON.parse(strFromU8(bytes));
  }

  const files = unzipSync(bytes);
  const all: { path: string; json: unknown }[] = [];
  for (const [path, content] of Object.entries(files)) {
    if (!path.toLowerCase().endsWith('.json')) continue;
    try {
      all.push({ path, json: JSON.parse(strFromU8(content)) });
    } catch {
      // JSON 이 아니면 건너뛴다
    }
  }
  if (all.length === 0) throw new Error('zip 안에서 JSON 파일을 찾지 못했어요.');

  // 이름으로 먼저 좁히되, 못 찾으면 전체를 내용으로 판별한다.
  // 로케일에 따라 경로가 "시청 기록/시청 기록.json" 처럼 달라진다.
  const named = all.filter((f) => looksLikeWatchHistoryPath(f.path));
  const picked = pickWatchHistory(named.length > 0 ? named : all);
  if (!picked) throw new Error('시청 기록 파일을 찾지 못했어요. YouTube 기록을 JSON으로 받았는지 확인해주세요.');
  return picked.json;
}

export function UploadFlow() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');
  const [days, setDays] = useState<DayGroup[]>([]);
  const [musicSkipped, setMusicSkipped] = useState(0);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setPhase('reading');
    setMessage('');
    setProgress('파일을 읽는 중…');

    try {
      if (file.size > MAX_FILE_BYTES) {
        throw new Error(
          '파일이 너무 커요. Takeout에서 "YouTube 및 YouTube Music"의 시청 기록만 선택해 다시 받아주세요.',
        );
      }

      const buffer = await readAsArrayBuffer(file);
      const raw = extractHistory(file.name, new Uint8Array(buffer));
      const parsed = parseWatchHistory(raw);

      if (parsed.views.length === 0) {
        throw new Error('시청 기록을 하나도 읽지 못했어요. 기록을 JSON 형식으로 받았는지 확인해주세요.');
      }

      const byDate = new Map<string, ParsedView[]>();
      for (const view of parsed.views) {
        const date = receiptDateFor(view.watched_at);
        const list = byDate.get(date);
        if (list) list.push(view);
        else byDate.set(date, [view]);
      }

      setDays(
        [...byDate.entries()]
          .map(([date, views]) => ({ date, views }))
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 30),
      );
      setMusicSkipped(parsed.skipped.music);
      setPhase('picking');
      setProgress('');
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '파일을 읽지 못했어요.');
      setPhase('error');
    }
  }

  async function post(url: string, body: unknown) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as Record<string, unknown>;
    if (!response.ok || result.ok !== true) {
      throw new Error(typeof result.error === 'string' ? result.error : '요청에 실패했어요');
    }
    return result;
  }

  async function run(day: DayGroup) {
    setPhase('working');
    setMessage('');

    try {
      const views = day.views.slice(0, MAX_VIEWS).map((v) => ({
        video_id: v.video_id,
        watched_at: v.watched_at,
      }));

      setProgress(`영상 정보를 가져오는 중… (${views.length}편)`);
      const imported = await post('/api/takeout/import', {
        receiptDate: day.date,
        views,
      });

      const pending = Array.isArray(imported.unanalyzed_ids)
        ? (imported.unanalyzed_ids as string[])
        : [];

      for (let i = 0; i < pending.length; i += BATCH) {
        const slice = pending.slice(i, i + BATCH);
        setProgress(
          `AI가 영상을 분류하는 중… ${Math.min(i + slice.length, pending.length)} / ${pending.length}`,
        );
        // 분류가 일부 실패해도 영수증은 나와야 한다. 실패한 배치는 건너뛴다.
        try {
          await post('/api/analyze-batch', { videoIds: slice, limit: BATCH });
        } catch {
          // 다음 배치 계속
        }
      }

      setProgress('영수증을 만드는 중…');
      await post('/api/receipts/generate', { receiptDate: day.date });

      router.push(`/receipt/${day.date}`);
      router.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '처리에 실패했어요.');
      setPhase('error');
    }
  }

  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
        <div className="header-side">
          <span className="muted small">2 / 2 · 시청 기록</span>
          <Link className="button" href="/onboarding">
            관심분야 바꾸기
          </Link>
        </div>
      </header>

      <section className="narrow-page">
        <p className="eyebrow accent">BRING YOUR HISTORY</p>
        <h1>시청 기록을 올려주세요</h1>

        {phase === 'idle' || phase === 'error' ? (
          <>
            <p className="description">
              Google Takeout에서 받은 zip을 그대로 올리면 돼요.
              <br />
              압축을 풀 필요 없어요.
            </p>

            <ol className="steps">
              <li>
                <a href="https://takeout.google.com" target="_blank" rel="noreferrer">
                  takeout.google.com
                </a>{' '}
                접속 → <strong>선택 해제</strong>로 전체 해제
              </li>
              <li>
                맨 밑으로 스크롤 → <strong>YouTube 및 YouTube Music</strong>만 체크
              </li>
              <li>
                <strong>모든 YouTube 데이터 포함됨</strong> 클릭 →{' '}
                <strong>시청 기록</strong>만 체크
              </li>
              <li>
                <strong>여러 형식</strong> 클릭 → 맨 밑으로 스크롤 → 기록을{' '}
                <strong>HTML에서 JSON으로</strong> 변경
                <span className="step-warn">
                  기본값이 HTML이에요. 안 바꾸면 파일을 읽을 수 없어요.
                </span>
              </li>
              <li>
                <strong>다음 단계</strong> → <strong>내보내기</strong> 클릭 (나머지는
                그대로 둬도 돼요)
              </li>
              <li>3~5분 뒤 메일이 와요. 받은 zip을 아래에 올려주세요.</li>
            </ol>

            <label className="button primary file-button">
              zip 또는 json 파일 선택
              <input type="file" accept=".zip,.json" onChange={onFile} hidden />
            </label>

            <p className="muted small">
              파일은 브라우저 안에서만 열려요. 서버로는 선택한 하루치만 전송돼요.
            </p>
          </>
        ) : null}

        {phase === 'reading' || phase === 'working' ? (
          <>
            <p className="description" role="status">
              {progress}
            </p>
            <p className="muted small">창을 닫지 말고 잠시만 기다려 주세요.</p>
          </>
        ) : null}

        {phase === 'picking' ? (
          <>
            <p className="description">
              어느 날의 영수증을 만들까요?
              <br />
              <span className="muted small">
                하루는 오전 4시부터 다음 날 오전 4시까지로 계산해요.
                {musicSkipped > 0 && ` · 음악 재생 ${musicSkipped}건은 제외했어요.`}
                <br />
                편수가 적은 날이 빨리 끝나요. 다른 날은 나중에 또 만들 수 있어요.
              </span>
            </p>
            <ul className="day-list">
              {days.map((day) => (
                <li key={day.date}>
                  <button type="button" onClick={() => run(day)}>
                    <span>{day.date}</span>
                    <span className="muted small">
                      {day.views.length}편
                      {day.views.length > MAX_VIEWS && ` (최근 ${MAX_VIEWS}편만)`}
                      {' · '}
                      {estimateLabel(day.views.length)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {message && (
          <p role="alert" className="small" style={{ color: '#b3261e' }}>
            {message}
          </p>
        )}

        {phase === 'error' && (
          <button type="button" className="button" onClick={() => setPhase('idle')}>
            다시 시도
          </button>
        )}
      </section>
    </main>
  );
}
