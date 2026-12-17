import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import ServiceWorkerRegister from "@/components/pwa/service-worker-register";
import "./globals.css";

const exo = localFont({
  src: "./fonts/Exo-Variable.woff2",
  variable: "--font-exo",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "RTC | Border Vehicle Tax Collection",
  description: "RTC border vehicle tax collection prototype.",
  applicationName: "RTC",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "RTC", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/rtc-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/rtc-512.png", sizes: "512x512", type: "image/png" }],
    apple: [{ url: "/icons/rtc-apple-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={exo.variable}>
      <body>{children}<Toaster /><ServiceWorkerRegister /></body>
    </html>
  );
}
