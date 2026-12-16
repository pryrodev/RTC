import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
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
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={exo.variable}>
      <body>{children}<Toaster /></body>
    </html>
  );
}
