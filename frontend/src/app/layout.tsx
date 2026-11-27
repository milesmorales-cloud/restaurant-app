import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { CartProvider } from "@/context/CartContext";
import { CartButton } from "@/components/CartDrawer";

const display = Playfair_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Saffron & Stone",
  description: "Contemporary Mediterranean dining in Dar es Salaam. Seasonal ingredients, warm hospitality.",
  openGraph: {
    title: "Saffron & Stone",
    description: "Contemporary Mediterranean dining in Dar es Salaam.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-surface text-ink font-sans" suppressHydrationWarning>
        <CartProvider>
          <header className="flex justify-between items-center px-6 py-4 border-b border-border">
            <Link href="/" className="font-display text-2xl md:text-3xl font-medium tracking-tight" aria-label="Saffron & Stone - Home">
              Saffron & Stone
            </Link>
            <nav className="flex gap-6 md:gap-8 font-medium text-sm tracking-wide items-center" aria-label="Main navigation">
              <Link href="/" className="hover:text-accent transition-colors">Home</Link>
              <Link href="/menu" className="hover:text-accent transition-colors">Menu</Link>
              <Link href="/reserve" className="hover:text-accent transition-colors">Reserve</Link>
              <CartButton />
            </nav>
          </header>
          <main className="flex-grow">{children}</main>
          <footer className="px-6 py-8 text-center text-xs text-ink-muted border-t border-border">
            <p>Saffron & Stone · Dar es Salaam, Tanzania</p>
            <p className="mt-1">© 2026 All rights reserved.</p>
            <div className="mt-3">
              <Link
                href="/staff/login"
                className="text-xs text-ink-muted/70 hover:text-accent transition-colors underline-offset-4 hover:underline"
              >
                Staff Portal
              </Link>
            </div>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
