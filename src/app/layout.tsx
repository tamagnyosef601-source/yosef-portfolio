import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { CSSProperties, ReactNode } from "react";
import "./globals.css";
import { getBasics, siteUrl } from "@/lib/content";
import { inkOn } from "@/lib/color";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const basics = await getBasics();
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: basics.seoTitle, template: `%s | ${basics.name}` },
    description: basics.seoDescription,
    openGraph: { siteName: basics.name, type: "website" },
  };
}
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#1f1f1f" }, { color: "#1f1f1f" }],
};

/** Runs before the first paint, so a visitor who chose light never sees a dark flash. */
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const basics = await getBasics();
  return (
    <html
      lang="en"
      className={archivo.variable}
      data-theme={basics.theme}
      style={{ "--accent": basics.accent, "--on-accent": inkOn(basics.accent) } as CSSProperties}
      suppressHydrationWarning
    >
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
