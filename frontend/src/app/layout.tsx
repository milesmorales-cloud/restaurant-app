import type { Metadata } from "next";
import { Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import Link from "next/link";

const display = Playfair_Display({
  variable: "--font-display",
  subsets: ["latin"],
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Editorial Restaurant",
  description: "A refined dining experience.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF8F5] text-[#1C1917] font-sans">
        <header className="flex justify-between items-center p-6 border-b border-[#E5E5E5]">
          <Link href="/" className="font-display text-2xl font-bold uppercase tracking-widest">
            Editorial
          </Link>
          <nav className="flex gap-6 font-medium text-sm uppercase tracking-wider">
            <Link href="/">Home</Link>
            <Link href="/menu">Menu</Link>
            <Link href="/reserve">Reserve</Link>
          </nav>
        </header>
        <main className="flex-grow">{children}</main>
        <footer className="p-6 text-center text-xs text-[#78716C] border-t border-[#E5E5E5]">
          © 2026 Editorial Restaurant. All rights reserved.
        </footer>
      </body>
    </html>
  );
}
