import type { Metadata } from "next"
import type { Viewport } from "next"
import "./globals.css"
import Navbar from "@/components/Navbar"
import { BottomNav } from "@/components/BottomNav"
import { TvModeProvider } from "@/components/TvMode"

export const metadata: Metadata = {
  title: "FlameTv — AI-Powered Streaming",
  description: "Mobile-first streaming app for legally distributable movies and series.",
  icons: [
    { rel: "icon", type: "image/png", sizes: "192x192", url: "/icon-192.png" },
    { rel: "icon", type: "image/png", sizes: "512x512", url: "/icon-512.png" },
  ],
  manifest: "/manifest.json",
  openGraph: {
    title: "FlameTv — AI-Powered Streaming",
    description: "Mobile-first streaming app for legally distributable movies and series.",
    type: "website",
  },
}

export const viewport: Viewport = {
  themeColor: "#ef4444",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased bg-bg text-text">
        <TvModeProvider>
          <Navbar />
          <main className="pb-16 md:pb-0">{children}</main>
          <BottomNav />
        </TvModeProvider>
      </body>
    </html>
  )
}
