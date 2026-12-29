import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { CartProvider } from "@/context/CartContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { Navbar, MainContent } from "@/components/Navbar";
import { CartDrawer } from "@/components/CartDrawer";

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
    >
      <body className="min-h-full flex flex-col bg-surface text-ink font-sans" suppressHydrationWarning>
        <CartProvider>
          <CurrencyProvider>
            <Navbar />
            <CartDrawer />
            <MainContent>{children}</MainContent>
            <footer className="px-6 py-8 text-center text-xs text-ink-muted border-t border-border">
              <p>Saffron & Stone · Dar es Salaam, Tanzania</p>
              <p className="mt-1">© 2026 All rights reserved.</p>
              {/*
                Subtle rate attribution required by the keyless currency-api terms.
                Strictly customer-facing; /counter and /admin remain in TZS.
              */}
              <p className="mt-3 text-[10px] text-ink-muted/50">
                Exchange rates via currency-api (keyless). Foreign-currency totals are
                estimates; orders are billed in TSh (TZS).
              </p>
              <div className="mt-3">
                <Link
                  href="/staff/login"
                  className="text-xs text-ink-muted/70 hover:text-accent transition-colors underline-offset-4 hover:underline"
                >
                  Staff Portal
                </Link>
              </div>
            </footer>
          </CurrencyProvider>
        </CartProvider>
      </body>
    </html>
  );
}
