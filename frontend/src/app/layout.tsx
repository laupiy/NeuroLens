import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NeuroLens",
  description: "Deteksi kondisi daun jambu biji (Psidium guajava) dengan YOLOv8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${poppins.variable} antialiased`}>
      <body className="min-h-dvh md:flex">
        <Sidebar />
        <main className="mx-auto w-full max-w-5xl min-w-0 space-y-6 p-5 pb-28 md:p-10">
          {children}
        </main>
      </body>
    </html>
  );
}
