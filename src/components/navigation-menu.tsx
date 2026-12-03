"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { checkModeratorStatusAction } from "@/app/actions/captions/caption-reports";

export default function NavigationMenu() {
  const pathname = usePathname();
  const [isModerator, setIsModerator] = useState(false);

  useEffect(() => {
    checkModeratorStatusAction().then(setIsModerator).catch(() => setIsModerator(false));
  }, []);

  // Content browsing items (public discovery + personal collection)
  const navItems = [
    { label: "Community", href: "/" },
    { label: "Favorites", href: "/favorites" },
    { label: "Drafts", href: "/drafts" },
    { label: "Images", href: "/my-images" },
    ...(isModerator ? [{ label: "Moderation", href: "/moderation" }] : []),
  ];

  return (
    <nav className="hidden sm:flex items-center space-x-2 lg:space-x-4 mx-6">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/" || pathname?.startsWith("/top-100")
            : pathname === item.href || pathname?.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "text-base font-medium transition-colors hover:text-primary",
              isActive ? "text-primary" : "text-muted-foreground"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
