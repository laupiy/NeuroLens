"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";

const links: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/deteksi", label: "Deteksi", icon: "leaf" },
  { href: "/kamera", label: "Kamera", icon: "camera" },
  { href: "/riwayat", label: "Riwayat", icon: "history" },
  { href: "/tentang", label: "Tentang", icon: "info" },
];

/** Sidebar from tablet width up, bottom bar on phones. */
export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-x-0 bottom-0 z-10 bg-dark-green text-beige md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:p-4">
      <p className="mb-8 hidden items-center gap-2 px-3 pt-2 text-xl font-semibold md:flex">
        <Icon name="leaf" /> NeuroLens
      </p>
      <nav aria-label="Navigasi utama" className="flex md:flex-col md:gap-1">
        {links.map(({ href, label, icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className="flex flex-1 flex-col items-center gap-1 py-2.5 text-xs hover:bg-beige/10 focus-visible:outline-beige aria-[current=page]:bg-beige/15 aria-[current=page]:font-semibold aria-[current=page]:text-rosy md:flex-none md:flex-row md:gap-3 md:rounded-lg md:px-3 md:text-base"
          >
            <Icon name={icon} />
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
