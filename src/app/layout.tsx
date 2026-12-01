import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Noto_Sans_Arabic } from "next/font/google";
import "./globals.css";

// Figma text styles: IBM Plex Sans (Regular/Medium/SemiBold) and Noto Sans Arabic for the product name.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-noto-arabic",
  subsets: ["arabic"],
  weight: ["400", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Muhallil al-Mustanadat (محلل المستندات)",
  description:
    "Upload PDF or Word documents and ask questions about them. Private to your browser session — no account needed.",
  applicationName: "Muhallil al-Mustanadat (محلل المستندات)",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plex.variable} ${notoArabic.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* Before first paint: skip the intro for visitors who already saw it in this browser session */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("muhallil.splash.seen")==="1")document.documentElement.setAttribute("data-splash","seen")}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
