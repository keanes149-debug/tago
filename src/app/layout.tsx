import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { marca } from "@/config/marca";
import "./globals.css";

// Letra Barlow, guardada en el proyecto (no se descarga de Google).
const barlow = localFont({
  src: [
    { path: "./fuentes/b500.woff2", weight: "500" },
    { path: "./fuentes/b600.woff2", weight: "600" },
    { path: "./fuentes/b700.woff2", weight: "700" },
  ],
  variable: "--font-barlow",
  display: "swap",
});

const barlowCondensada = localFont({
  src: [{ path: "./fuentes/bc700.woff2", weight: "700" }],
  variable: "--font-barlow-condensada",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${marca.nombre} · ${marca.frase}`,
  description: marca.descripcion,
  applicationName: marca.nombre,
  appleWebApp: { capable: true, title: marca.nombre, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icono.svg", type: "image/svg+xml" }],
    apple: "/icono-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: marca.colorTema,
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-BO" className={`${barlow.variable} ${barlowCondensada.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
