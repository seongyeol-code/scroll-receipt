import Link from 'next/link';

/**
 * 개인정보처리방침.
 *
 * Google OAuth 동의 화면을 프로덕션으로 게시하려면 이 URL 이 필요하다.
 * 형식 요건이기도 하지만, 실제로 우리는 구글 계정 정보를 받고
 * 영상 제목·설명을 외부 LLM 에 보낸다. 적어두는 것이 맞다.
 *
 * ⚠️ 내용을 고칠 때는 실제 동작과 반드시 맞출 것.
 *    여기 적힌 것보다 더 많이 수집하면 그 순간 거짓말이 된다.
 */

export const metadata = {
  title: '개인정보처리방침 | SCROLL RECEIPT',
};

const UPDATED = '2026년 9월 16일';
const CONTACT = 'silgil8119@gmail.com';

export default function Privacy() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/">
          SCROLL RECEIPT ↗
        </Link>
        <span className="muted small">개인정보처리방침</span>
      </header>

      <article className="policy">
        <h1>개인정보처리방침</h1>
        <p className="muted small">최종 수정일 · {UPDATED}</p>

        <p>
          SCROLL RECEIPT(이하 &ldquo;서비스&rdquo;)는 이용자의 유튜브 시청 기록을 분석해
          하루치 &ldquo;주의력 영수증&rdquo;을 만들어 주는 서비스입니다. 이 문서는 서비스가
          어떤 정보를 받고, 무엇에 쓰며, 어디로 보내는지를 설명합니다.
        </p>

        <h2>1. 수집하는 정보</h2>
        <ul>
          <li>
            <strong>구글 계정 정보</strong> — 이메일 주소, 이름, 프로필 이미지.
            로그인 식별에만 사용합니다.
          </li>
          <li>
            <strong>이용자가 직접 올린 시청 기록</strong> — Google Takeout 파일에서
            이용자가 <em>선택한 하루치</em>의 영상 ID 와 시청 시각.
          </li>
          <li>
            <strong>관심분야 선택값</strong> — 이용자가 고른 카테고리 목록.
          </li>
        </ul>

        <h2>2. 수집하지 않는 정보</h2>
        <ul>
          <li>
            <strong>전체 시청 기록을 받지 않습니다.</strong> 업로드한 파일은 이용자의
            브라우저 안에서만 열리고, 서버로는 이용자가 선택한 하루치만 전송됩니다.
          </li>
          <li>
            <strong>이용자의 유튜브 계정에 접근하지 않습니다.</strong> 구글 로그인에서
            요청하는 권한은 이메일과 기본 프로필뿐이며, YouTube 계정 권한은
            요청하지도 보유하지도 않습니다.
          </li>
          <li>결제 정보, 연락처, 위치 정보를 수집하지 않습니다.</li>
        </ul>

        <h2>3. 이용 목적</h2>
        <p>
          받은 정보는 오직 이용자 본인의 영수증을 만들고 보여주기 위해 사용합니다.
          광고에 사용하지 않으며, 제3자에게 판매하지 않습니다.
        </p>

        <h2>4. 외부로 전송되는 정보</h2>
        <ul>
          <li>
            <strong>Anthropic (Claude API)</strong> — 영상의 <em>제목·설명·채널명</em>을
            보내 카테고리와 감정 톤을 분류합니다. 이용자를 식별할 수 있는 정보
            (이메일, 이름, 이용자 ID)는 <strong>함께 보내지 않습니다.</strong>
          </li>
          <li>
            <strong>YouTube Data API (Google)</strong> — 영상 ID 로 공개된 영상 정보
            (제목, 채널, 길이, 설명)를 조회합니다. 이용자 정보는 보내지 않습니다.
          </li>
          <li>
            <strong>Supabase</strong> — 데이터베이스와 인증을 제공합니다. 위 1항의
            정보가 여기에 저장됩니다.
          </li>
          <li>
            <strong>Vercel</strong> — 서비스를 호스팅합니다.
          </li>
        </ul>

        <h2>5. 보관과 삭제</h2>
        <p>
          정보는 이용자가 삭제를 요청할 때까지 보관합니다. 계정과 관련 데이터
          (시청 기록, 생성된 영수증, 관심분야) 전체 삭제를 원하시면 아래 이메일로
          요청해 주세요. 확인 후 지체 없이 삭제합니다.
        </p>
        <p className="muted small">
          영상의 공개 메타데이터(제목·채널 등)는 특정 이용자에게 귀속되지 않는
          공용 데이터로, 이용자 삭제 시에도 남을 수 있습니다. 이 데이터만으로는
          누가 무엇을 보았는지 알 수 없습니다.
        </p>

        <h2>6. 만 14세 미만 아동</h2>
        <p>
          서비스는 만 14세 미만 아동을 대상으로 하지 않으며, 아동의 정보를
          의도적으로 수집하지 않습니다.
        </p>

        <h2>7. 문의</h2>
        <p>
          개인정보 관련 문의와 삭제 요청은 <a href={`mailto:${CONTACT}`}>{CONTACT}</a> 로
          보내주세요.
        </p>

        <h2>8. 변경</h2>
        <p>
          이 방침이 변경되면 이 페이지에 게시하고 최종 수정일을 갱신합니다.
        </p>

        <p className="muted small">
          <Link href="/">← 홈으로</Link>
        </p>
      </article>
    </main>
  );
}
