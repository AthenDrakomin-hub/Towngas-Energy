import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PLATFORM } from "@/lib/constants";
import { Providers } from "@/components/providers";
import { PlatformDisclaimer } from "@/components/PlatformDisclaimer";
import { SupportWidget } from "@/components/SupportWidget";

export const metadata: Metadata = {
  title: `${PLATFORM.fullName}`,
  description: `${PLATFORM.fullName} · 港华能源以零碳智慧工业园区为核心场景，提供分布式光伏、新型储能、充换电、多能联供与能效管理、碳管理、绿电交易、资产托管等一站式服务`,
  applicationName: "港华能源",
  manifest: "/site.webmanifest?v=2",
  appleWebApp: {
    capable: true,
    title: "港华能源",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", type: "image/x-icon", sizes: "any" },
      { url: "/favicon-32x32.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png?v=2", type: "image/png", sizes: "16x16" },
      { url: "/favicon.svg?v=2", type: "image/svg+xml" },
      { url: "/icon-192.png?v=2", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png?v=2", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: [{ url: "/apple-touch-icon.png?v=2", type: "image/png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#04101f",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">
        <Providers>
          {children}
          <SupportWidget />
        </Providers>
        <PlatformDisclaimer />
      </body>
    </html>
  );
}
