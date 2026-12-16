import type { MetadataRoute } from "next";
import { marca } from "@/config/marca";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${marca.nombre} · ${marca.frase}`,
    short_name: marca.nombre,
    description: marca.descripcion,
    lang: "es-BO",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: marca.colorTema,
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
