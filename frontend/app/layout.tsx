import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Moldura } from "@/components/Moldura";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // As rotas filhas dizem so o assunto ("Evolucao"); o template completa.
  title: { default: "Falange", template: "%s - Falange" },
  description: "Organizador de tasks do time: board, evolucao e prova de cada entrega",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Moldura>{children}</Moldura>
      </body>
    </html>
  );
}
