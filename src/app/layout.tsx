import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PLATFORM } from "@/lib/constants";
import { Providers } from "@/components/providers";
import { PlatformDisclaimer } from "@/components/PlatformDisclaimer";

export const metadata: Metadata = {
  title: `${PLATFORM.fullName}`,
  description: `${PLATFORM.fullName} · 港华绿电 / 港华碳资产 / 港华数能 / 港华综能 四位一体`,
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png", sizes: "64x64" }, { url: "/favicon.ico", type: "image/x-icon", sizes: "32x32" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
        <PlatformDisclaimer />
      </body>
    </html>
  );
}
