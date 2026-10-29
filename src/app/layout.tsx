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

export const metadata: Metadata = {
  title: "NFT 인형뽑기",
  description: "집게로 건진 펭귄마다 16자리 DNA로 생김새가 정해지는 오락실 NFT 인형뽑기",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${display.variable} ${text.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
