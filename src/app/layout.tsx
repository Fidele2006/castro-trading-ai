import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CASTRO TRADING AI",
  description: "Tableau de bord pédagogique d'analyse technique crypto",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
