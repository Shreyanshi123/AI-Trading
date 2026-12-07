import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuantMind Pro - Indian Market Multi-Agent AI Desk",
  description: "Institutional Indian Equity Trading & Smart Basket Allocator",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark h-full antialiased font-sans">
      <body className="min-h-full flex flex-col bg-slate-950 text-slate-100">{children}</body>
    </html>
  );
}
