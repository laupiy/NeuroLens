"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";

const modes: { href: string; label: string; icon: IconName }[] = [
  { href: "/deteksi", label: "Photo", icon: "leaf" },
  { href: "/deteksi/video", label: "Video", icon: "video" },
  { href: "/kamera", label: "Live Webcam", icon: "camera" },
];

/** Links rather than tabs: leaving a mode unmounts it, which releases its camera or video job. */
export default function ModeNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mode deteksi" className="flex gap-6 border-b border-line">
      {modes.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="-mb-px flex items-center gap-2 border-b-3 border-transparent py-2.5 text-dark-green/80 hover:border-line hover:text-dark-green aria-[current=page]:border-moss aria-[current=page]:font-semibold aria-[current=page]:text-dark-green"
        >
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
