import type { MetadataRoute } from "next";

/** 홈 화면에 추가할 때 쓰는 이름과 색 (아이콘은 같은 폴더의 icon.svg·apple-icon.png) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pengrab: 조작할 수 없는 펭귄 뽑기",
    short_name: "펭그랩",
    description: "Sepolia 테스트넷에서 Chainlink VRF로 판정하는 펭귄 인형뽑기",
    start_url: "/",
    display: "standalone",
    background_color: "#121016",
    theme_color: "#D42A20",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
