import type { Metadata } from "next";
import { Navbar } from "../components/Navbar/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lava-Rápido Express",
  description: "Catálogo de serviços e agendamento online",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
