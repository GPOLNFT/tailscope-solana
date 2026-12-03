import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SolanaProvider } from "@/components/SolanaProvider";

const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "TailScope | Solana Long-Tail LP Backtester & Execution Risk Terminal",
  description:
    "Deterministic LP backtester, wallet swap execution auditor, and tokenized RWA liquidity risk workbench on Solana, powered by CoinGecko API.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakartaSans.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#070b0f] text-slate-100 flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
