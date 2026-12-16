import type { Metadata, Viewport } from "next";
import { marca } from "@/config/marca";
import "./globals.css";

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
    <html lang="es-BO" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
