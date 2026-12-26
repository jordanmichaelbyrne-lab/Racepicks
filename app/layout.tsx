import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import MobileBottomNav from "./components/MobileBottomNav";
import CapacitorStatusBar from "./components/CapacitorStatusBar";
import PullToRefresh from "./components/PullToRefresh";
import SwipeBack from "./components/SwipeBack";
import Footer from "./components/Footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.mxgatepicks.com"),
  title: "MX Gatepicks.",
  description:
    "Australia's Supercross, Motocross and SMX tipping competition.",

  openGraph: {
    title: "MX Gatepicks.",
    description:
      "Australia's Supercross, Motocross and SMX tipping competition.",
    images: ["/images/share.jpg"],
    siteName: "MX Gatepicks.",
    locale: "en_AU",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "MX Gatepicks.",
    description:
      "Australia's Supercross, Motocross and SMX tipping competition.",
    images: ["/images/share.jpg"],
  },
};

// This is the prerequisite for env(safe-area-inset-*) to work at all —
// without viewport-fit=cover, those values always resolve to 0px, even
// on a notched/gesture-nav device. Only actually matters inside the
// Capacitor app (a normal browser tab ignores viewport-fit and just
// renders normally), so this has no effect on the regular website.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Sets the native status bar to match the app's black theme —
            only does anything inside the Capacitor app, no effect on
            the regular website. */}
        <CapacitorStatusBar />

        <PullToRefresh />
        <SwipeBack />

        {children}

        {/* Site-wide footer: social links, store links, report a bug */}
        <Footer />

        {/* Spacer so the fixed mobile nav doesn't cover page content */}
        <div className="h-24 md:hidden" />

        {/* Mobile Bottom Navigation */}
        <MobileBottomNav />
      </body>
    </html>
  );
}
