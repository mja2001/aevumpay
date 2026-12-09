import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QStream Vault — Programmable Payroll & Auto-Split on QDay Aevum",
  description: "Real-time tUSD8 payroll streaming with atomic 3-way tax, savings, and net payout routing on QDay Aevum.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
