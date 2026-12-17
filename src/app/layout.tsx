import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Sistema visual Etapa 1 (docs/etapa-1/sistema-visual-etapa-1.md §2.2) —
// loaded once here so the whole app shares the same three fonts.
// Desde 2026-12-14 los archivos viven en src/app/fonts (subconjunto latin de
// Google Fonts, licencia OFL junto a cada uno) en vez de next/font/google: el
// build ya no descarga nada, y una falla de red de Google Fonts tiró dos deploys
// de Vercel (PR #15 y #17). Son fuentes variables: un archivo cubre los pesos.
const ebGaramond = localFont({
  src: "./fonts/eb-garamond-latin.woff2",
  variable: "--font-gothic-headline",
  weight: "600 700",
  display: "swap",
});
const hankenGrotesk = localFont({
  src: "./fonts/hanken-grotesk-latin.woff2",
  variable: "--font-gothic-body",
  weight: "400 500",
  display: "swap",
});
const jetBrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  variable: "--font-gothic-data",
  weight: "500",
  display: "swap",
});

export const metadata: Metadata = {
  title: "D&D Combat Tracker",
  description: "Track initiative, HP and conditions at the table",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body
        className={`${ebGaramond.variable} ${hankenGrotesk.variable} ${jetBrainsMono.variable} min-h-screen bg-gothic-background font-gothic-body text-gothic-on-surface antialiased`}
      >
        <main>{children}</main>
      </body>
    </html>
  );
}
