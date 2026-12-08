import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Neufin Instant Quote (prototype)",
  description: "Share verified IES electricity credentials, get an indicative savings quote, request a Neufin plan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a href="/" className="brand">Neufin Instant Quote</a>
          <span className="pill">Prototype · synthetic data · IES mocked</span>
          <a href="/admin" className="adminlink">Admin</a>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
