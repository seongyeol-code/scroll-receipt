import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SCROLL RECEIPT | 오늘의 스크롤 영수증',
  description:
    '유튜브 시청 기록에서 발견하는 나의 관심사. 오늘의 주의력을 한 장의 영수증으로.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
