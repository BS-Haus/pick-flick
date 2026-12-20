import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Limelight, Inter } from "next/font/google";
import "./globals.css";

const board = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-board" });
const marquee = Limelight({ subsets: ["latin"], weight: "400", variable: "--font-marquee" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Pick Flick",
  description: "Put up your watchlist. Your friends score it. Find out what to watch first.",
};
export const viewport: Viewport = { themeColor: "#140708", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${board.variable} ${marquee.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
