/**
 * Takeout 시청기록에서 하루치를 뽑아 videos 테이블에 채운다.
 * analyze-batch 를 실데이터로 돌려보기 위한 시드 스크립트.
 *
 *   npx tsx scripts/seed-from-takeout.ts <takeout.zip | watch-history.json> [옵션]
 *
 * 옵션:
 *   --date 2026-09-13     대상 영수증 날짜 (KST 04시 경계). 생략하면 날짜별 통계만 출력
 *   --user <uuid>         이 사용자의 view_events 도 함께 채운다 (auth.users 에 있어야 함)
 *   --limit 200           videos 에 넣을 최대 영상 수 (기본 200)
 *   --include-music       YouTube Music 재생도 포함 (기본 제외)
 *   --dry-run             DB 에 쓰지 않고 무엇이 들어갈지만 출력
 *
 * 필요한 환경변수(.env.local): YOUTUBE_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *
 * 참고: src/lib/supabase/admin.ts 는 'server-only' 를 임포트하므로 Node 스크립트에서
 *       쓸 수 없다. 여기서는 관리자 클라이언트를 직접 만든다.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { createClient } from '@supabase/supabase-js';
import {
  parseWatchHistory,
  pickWatchHistory,
  looksLikeWatchHistoryPath,
  type ParsedView,
} from '../src/lib/takeout/parse';
import { receiptDateFor } from '../src/lib/receipt/computeStats';
import { fetchVideoMetadata } from '../src/lib/youtube/fetchVideos';
import type { Database } from '../src/lib/supabase/database.types';

// ── 환경변수 ────────────────────────────────────────────────────
function loadEnvLocal(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const raw = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[trimmed.slice(0, eq).trim()] = value;
    }
  } catch {
    console.error('⚠️  .env.local 을 읽지 못했습니다. 리포 루트에서 실행하세요.');
  }
  return env;
}

// ── 인자 파싱 ───────────────────────────────────────────────────
const argv = process.argv.slice(2);
function flag(name: string): boolean {
  return argv.includes(`--${name}`);
}
function option(name: string): string | null {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
}

/** 값을 받는 옵션. 그 뒤 인자는 입력 경로로 오인하면 안 된다. */
const VALUED_OPTIONS = new Set(['date', 'limit', 'user']);

function findInputPath(): string | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      if (VALUED_OPTIONS.has(arg.slice(2))) i += 1; // 옵션 값 건너뛰기
      continue;
    }
    return arg;
  }
  return null;
}

const inputPath = findInputPath();
const targetDate = option('date');
const userId = option('user');
const limit = Number(option('limit') ?? 200);
const includeMusic = flag('include-music');
const dryRun = flag('dry-run');

if (!inputPath) {
  console.error('사용법: npx tsx scripts/seed-from-takeout.ts <takeout.zip | watch-history.json> [--date YYYY-MM-DD]');
  process.exit(1);
}

// ── 시청기록 JSON 찾기 ──────────────────────────────────────────
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function loadCandidates(path: string): { path: string; json: unknown }[] {
  if (path.toLowerCase().endsWith('.zip')) {
    const files = unzipSync(new Uint8Array(readFileSync(path)));
    const out: { path: string; json: unknown }[] = [];
    for (const [name, bytes] of Object.entries(files)) {
      if (!looksLikeWatchHistoryPath(name)) continue;
      try {
        out.push({ path: name, json: JSON.parse(strFromU8(bytes)) });
      } catch {
        // JSON 이 아니면 건너뛴다
      }
    }
    return out;
  }
  if (statSync(path).isDirectory()) {
    return walk(path)
      .filter(looksLikeWatchHistoryPath)
      .map((p) => ({ path: p, json: JSON.parse(readFileSync(p, 'utf8')) }));
  }
  return [{ path, json: JSON.parse(readFileSync(path, 'utf8')) }];
}

async function main() {
  const env = loadEnvLocal();
  console.log(`입력: ${inputPath}\n`);

  const candidates = loadCandidates(inputPath!);
  const picked = pickWatchHistory(candidates);
  if (!picked) {
    console.error('❌ 시청기록으로 보이는 JSON 을 찾지 못했습니다.');
    process.exit(1);
  }
  console.log(`시청기록 파일: ${picked.path}`);

  const { views, skipped } = parseWatchHistory(picked.json, { includeMusic });
  console.log(`파싱: ${views.length.toLocaleString()}건 · 건너뜀`, skipped);

  // ── 날짜별 집계 ───────────────────────────────────────────────
  const byDate = new Map<string, ParsedView[]>();
  for (const view of views) {
    const date = receiptDateFor(view.watched_at);
    const bucket = byDate.get(date);
    if (bucket) bucket.push(view);
    else byDate.set(date, [view]);
  }

  if (!targetDate) {
    const dates = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    console.log('\n=== 최근 15일 (KST 04시 경계) ===');
    for (const [date, list] of dates.slice(0, 15)) {
      const unique = new Set(list.map((v) => v.video_id)).size;
      console.log(`  ${date}  ${String(list.length).padStart(4)}편 (고유 ${unique})`);
    }
    console.log('\n--date YYYY-MM-DD 로 대상 날짜를 지정하세요.');
    return;
  }

  const dayViews = byDate.get(targetDate) ?? [];
  if (dayViews.length === 0) {
    console.error(`❌ ${targetDate} 에 해당하는 기록이 없습니다.`);
    process.exit(1);
  }

  const uniqueIds = [...new Set(dayViews.map((v) => v.video_id))].slice(0, limit);
  console.log(`\n=== ${targetDate} ===`);
  console.log(`  시청 기록  ${dayViews.length}건`);
  console.log(`  고유 영상  ${new Set(dayViews.map((v) => v.video_id)).size}개`);
  console.log(`  조회 대상  ${uniqueIds.length}개 (limit ${limit})`);
  console.log(`  예상 쿼터  ${Math.ceil(uniqueIds.length / 50)} units / 일일 10,000`);

  console.log('\n  샘플 5개:');
  for (const view of dayViews.slice(0, 5)) {
    console.log(`    ${view.channel_name ?? '(채널없음)'} — ${view.title.slice(0, 40)}`);
  }

  if (dryRun) {
    console.log('\n--dry-run 이므로 여기서 종료합니다.');
    return;
  }

  // ── YouTube 메타데이터 조회 ───────────────────────────────────
  const youtubeKey = process.env.YOUTUBE_API_KEY ?? env.YOUTUBE_API_KEY;
  if (!youtubeKey) {
    console.error('❌ YOUTUBE_API_KEY 가 없습니다.');
    process.exit(1);
  }

  console.log('\nYouTube Data API 조회 중...');
  const result = await fetchVideoMetadata(uniqueIds, youtubeKey);
  console.log(`  조회 성공 ${result.videos.length}개`);
  console.log(`  누락(삭제·비공개) ${result.missingIds.length}개`);
  console.log(`  쿼터 사용 ${result.quotaUnitsUsed} units`);

  const shorts = result.videos.filter((v) => v.duration_seconds !== null && v.duration_seconds <= 60).length;
  const unknown = result.videos.filter((v) => v.duration_seconds === null).length;
  console.log(`  Shorts ${shorts} / 롱폼 ${result.videos.length - shorts - unknown} / 길이미상 ${unknown}`);

  if (result.videos.length === 0) {
    console.error('❌ 저장할 영상이 없습니다.');
    process.exit(1);
  }

  // ── Supabase 저장 ─────────────────────────────────────────────
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('❌ NEXT_PUBLIC_SUPABASE_URL 또는 SUPABASE_SERVICE_ROLE_KEY 가 없습니다.');
    process.exit(1);
  }

  const admin = createClient<Database>(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // is_short 는 GENERATED 컬럼이므로 절대 보내지 않는다 (타입이 이미 막고 있다).
  const { error } = await admin.from('videos').upsert(
    result.videos.map((v) => ({
      id: v.id,
      title: v.title,
      channel_id: v.channel_id,
      channel_name: v.channel_name,
      duration_seconds: v.duration_seconds,
      description: v.description,
      published_at: v.published_at,
    })),
    { onConflict: 'id' },
  );

  if (error) {
    console.error(`\n❌ 저장 실패: ${error.code ?? ''} ${error.message}`);
    process.exit(1);
  }

  const { count } = await admin
    .from('videos')
    .select('id', { count: 'exact', head: true })
    .is('analyzed_at', null);

  console.log(`\n✅ videos 저장 완료 — ${result.videos.length}개`);
  console.log(`   미분석(analyzed_at IS NULL) 총 ${count ?? '?'}개`);

  // ── view_events ────────────────────────────────────────────────
  if (userId) {
    // videos 에 실제로 저장된 영상만 넣는다. 없는 id 를 넣으면 FK 위반이다.
    const storedIds = new Set(result.videos.map((v) => v.id));
    const events = dayViews
      .filter((v) => storedIds.has(v.video_id))
      .map((v) => ({
        user_id: userId,
        video_id: v.video_id,
        watched_at: v.watched_at,
        source: 'takeout' as const,
      }));

    // UNIQUE(user_id, video_id, watched_at) — 재실행해도 중복이 쌓이지 않는다.
    const { error: eventError } = await admin
      .from('view_events')
      .upsert(events, {
        onConflict: 'user_id,video_id,watched_at',
        ignoreDuplicates: true,
      });

    if (eventError) {
      console.error(`\n❌ view_events 저장 실패: ${eventError.code ?? ''} ${eventError.message}`);
      if (eventError.code === '23503') {
        console.error('   FK 위반 — --user 로 넘긴 UUID 가 auth.users 에 없습니다.');
      }
      process.exit(1);
    }

    const { count: eventCount } = await admin
      .from('view_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    console.log(`✅ view_events 저장 완료 — ${events.length}건 (이 사용자 누적 ${eventCount ?? '?'}건)`);
    const skippedEvents = dayViews.length - events.length;
    if (skippedEvents > 0) {
      console.log(`   건너뜀 ${skippedEvents}건 (videos 에 없는 영상 — 삭제·비공개)`);
    }
  } else {
    console.log('\n   --user <uuid> 를 주면 view_events 도 함께 채웁니다.');
  }

  console.log('\n다음 단계:');
  console.log('   1) LLM 분류   POST /api/analyze-batch');
  console.log('   2) 영수증 생성 POST /api/receipts/generate');
}

void main().catch((err) => {
  console.error('\n❌ 예상치 못한 오류:', err instanceof Error ? err.message : err);
  process.exit(1);
});
