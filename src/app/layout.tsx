import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { LocaleProvider } from "@/components/locale-provider";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "General Shop",
  title: {
    default: "General Shop",
    template: "%s | General Shop",
  },
  description:
    "A mobile-first shop operations workspace for independent retailers in Bangladesh.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/shop-mark.svg",
    apple: "/icons/shop-mark.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "General Shop",
  },
};

export const viewport: Viewport = {
  themeColor: "#f7f8f6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <LocaleProvider>
          <AppShell>{children}</AppShell>
        </LocaleProvider>
      </body>
    </html>
  );
}
