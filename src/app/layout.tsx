import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import "./life.css";

const font = Instrument_Sans({ subsets: ["latin"], display: "swap", variable: "--font" });

export const metadata: Metadata = {
  title: "Life Right",
  applicationName: "Life Right",
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
  // "default" lets the bar at the top take the colour of the page. Don't use black-translucent: iOS 27 blurs it.
  appleWebApp: { capable: true, title: "Life Right", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes", "life-build": process.env.NEXT_PUBLIC_BUILD ?? "local" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

/** Paints the last colours before anything else shows, so opening it at night never flashes white. */
const FIRST = `try{var s=JSON.parse(localStorage.getItem("life:sky")||"null");if(s&&s.length<900)document.documentElement.style.cssText=s}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={font.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: FIRST }} /></head>
      <body>{children}</body>
    </html>
  );
}
