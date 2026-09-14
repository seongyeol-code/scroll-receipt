/**
 * YouTube Data API 배치 조회 스모크 테스트.
 * Next.js 스캐폴딩 없이 단독 실행된다.
 *
 *   npx tsx scripts/youtube-smoke.ts
 *   npx tsx scripts/youtube-smoke.ts dQw4w9WgXcQ jNQXAC9IVRw
 *
 * .env.local 의 YOUTUBE_API_KEY 를 읽는다.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fetchVideoMetadata } from '../src/lib/youtube/fetchVideos';
import { YouTubeApiError, YouTubeQuotaExceededError } from '../src/lib/youtube/types';

function loadEnvLocal(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const raw = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    }
  } catch {
    console.error('⚠️  .env.local 을 읽지 못했습니다. 리포 루트에서 실행하세요.');
  }
  return env;
}

// 기본 샘플: 롱폼 / 초단편 / 존재하지 않는 ID 를 섞어 3가지 경로를 모두 태운다.
const DEFAULT_IDS = [
  'jNQXAC9IVRw', // "Me at the zoo" — 19초, is_short 경계 아래
  'dQw4w9WgXcQ', // 3분대 롱폼
  'aaaaaaaaaaa', // 존재하지 않음 → missingIds 로 떨어져야 함
];

async function main() {
  const env = loadEnvLocal();
  const apiKey = process.env.YOUTUBE_API_KEY ?? env.YOUTUBE_API_KEY;

  if (!apiKey) {
    console.error('❌ YOUTUBE_API_KEY 를 찾을 수 없습니다.');
    process.exit(1);
  }

  const ids = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_IDS;
  console.log(`조회할 ID ${ids.length}개\n`);

  try {
    const started = Date.now();
    const result = await fetchVideoMetadata(ids, apiKey);
    const elapsed = Date.now() - started;

    for (const v of result.videos) {
      const isShort = v.duration_seconds === null ? 'null(라이브?)' : v.duration_seconds <= 60;
      console.log(`[${v.id}]`);
      console.log(`  title            : ${v.title}`);
      console.log(`  channel_name     : ${v.channel_name}`);
      console.log(`  duration_seconds : ${v.duration_seconds}`);
      console.log(`  is_short (파생)  : ${isShort}`);
      console.log(`  published_at     : ${v.published_at}`);
      console.log(`  description      : ${(v.description ?? '').slice(0, 60).replace(/\n/g, ' ')}…`);
      console.log('');
    }

    console.log('---');
    console.log(`조회 성공     : ${result.videos.length}건`);
    console.log(`누락(삭제/비공개): ${result.missingIds.length}건 ${JSON.stringify(result.missingIds)}`);
    console.log(`쿼터 사용     : ${result.quotaUnitsUsed} units (일일 한도 10,000)`);
    console.log(`소요 시간     : ${elapsed}ms`);

    if (result.missingIds.length === 0) {
      console.log('\n⚠️  누락 ID 가 0건입니다. 존재하지 않는 ID 경로가 검증되지 않았습니다.');
    }
  } catch (err) {
    if (err instanceof YouTubeQuotaExceededError) {
      console.error('❌ 쿼터 초과. 자정(PT) 이후 재시도하세요.');
    } else if (err instanceof YouTubeApiError) {
      console.error(`❌ API 오류 ${err.status}`);
      console.error(err.body.slice(0, 500));
      if (err.status === 403) {
        console.error(
          '\n확인할 것: Google Cloud 콘솔에서 (1) YouTube Data API v3 가 활성화됐는지 ' +
            '(2) API 키 제한이 이 실행 환경을 막고 있지 않은지',
        );
      }
    } else {
      console.error('❌ 예상치 못한 오류:', err);
    }
    process.exit(1);
  }
}

void main();
