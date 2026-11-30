import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Instrument_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/views";
import { BOOT } from "@/lib/boot";
import "./globals.css";

const display = Bodoni_Moda({ style: ["normal", "italic"], subsets: ["latin", "latin-ext"], variable: "--font-bodoni" });
const body = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-instrument" });

export const metadata: Metadata = {
  title: { default: "Flacon", template: "%s | Flacon" },
  description: "Keep your fragrance collection, filed by when to wear it.",
};
export const viewport: Viewport = { themeColor: "#10211f" };

// Some browser extensions (Bitdefender's bis_* among them) stamp attributes on every element before React starts,
// which React reports as a hydration error. Strip those attributes as they appear, until the page is running.
const guard = `(()=>{const bad=n=>n.startsWith("bis_")||n.startsWith("__processed_");
const clean=e=>{if(e.nodeType!==1)return;for(const a of [...e.attributes])if(bad(a.name))e.removeAttribute(a.name);for(const c of e.children)clean(c)};
const o=new MutationObserver(l=>{for(const m of l){if(m.type==="attributes"){if(bad(m.attributeName))m.target.removeAttribute(m.attributeName)}else m.addedNodes.forEach(clean)}});
o.observe(document.documentElement,{subtree:true,childList:true,attributes:true});
addEventListener("load",()=>setTimeout(()=>o.disconnect(),3000))})()`;

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable}`}><head><script dangerouslySetInnerHTML={{ __html: guard + ";" + BOOT }} /></head><body suppressHydrationWarning><Shell>{children}</Shell></body></html>;
}
