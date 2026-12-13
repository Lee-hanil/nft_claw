import type { Metadata } from "next";
import { Black_Han_Sans, Gothic_A1 } from "next/font/google";
import "./globals.css";

const display = Black_Han_Sans({
  variable: "--font-bhs",
  weight: "400",
  subsets: ["latin"],
  preload: false,
});

const text = Gothic_A1({
  variable: "--font-gothic",
  weight: ["400", "700", "800"],
  subsets: ["latin"],
  preload: false,
});

const SITE_NAME = "Pengrab";
const TITLE = "Pengrab: 조작할 수 없는 펭귄 뽑기";
const DESCRIPTION =
  "집게로 건진 펭귄마다 16자리 DNA로 생김새가 정해지는 오락실 NFT 인형뽑기. Sepolia 테스트넷에서 Chainlink VRF로 컨트랙트가 판정합니다.";

// 공유 미리보기 이미지는 같은 폴더의 opengraph-image.png·twitter-image.png (기계 화면 캡처)
export const metadata: Metadata = {
  metadataBase: new URL("https://penguin-claw.vercel.app"),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", locale: "ko_KR", siteName: SITE_NAME, title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${display.variable} ${text.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
