import type { Metadata } from "next";
import { marca } from "@/config/marca";

export const metadata: Metadata = {
  title: `Admin · ${marca.nombre}`,
  robots: { index: false, follow: false },
};

export default function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  return <div className="flex-1 bg-tinta-100">{children}</div>;
}
