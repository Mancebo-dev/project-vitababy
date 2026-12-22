"use client";

import { LogOut, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "@/infrastructure/auth/client";
import { GlobalNotificationBell } from "./GlobalNotificationsCenter";
import { navItems } from "./Sidebar";

export function MobileNav() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const pushedHistoryRef = useRef(false);

  const openMenu = useCallback(() => {
    setIsOpen(true);
    if (typeof window !== "undefined" && !pushedHistoryRef.current) {
      window.history.pushState({ adminMobileNavOpen: true }, "");
      pushedHistoryRef.current = true;
    }
  }, []);

  const closeByDismiss = useCallback(() => {
    setIsOpen(false);
    if (typeof window !== "undefined" && pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
    }
  }, []);

  const closeForNavigation = useCallback(() => {
    pushedHistoryRef.current = false;
    setIsOpen(false);
  }, []);

  // Close drawer when route changes
  // biome-ignore lint/correctness/useExhaustiveDependencies: Close menu on route change
  useEffect(() => {
    pushedHistoryRef.current = false;
    setIsOpen(false);
  }, [pathname]);

  // Close drawer on browser back button or Escape key
  useEffect(() => {
    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        closeByDismiss();
      }
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeByDismiss]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const handleSignOut = async () => {
    pushedHistoryRef.current = false;
    setIsOpen(false);
    await signOut();
    router.push("/login");
  };

  return (
    <div className="md:hidden">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-[#e4e2de] fixed top-0 left-0 right-0 z-40 shadow-xs min-h-[60px]">
        <Link
          href="/admin"
          className="flex items-center gap-2.5 min-h-[44px] min-w-0"
        >
          <Image
            src="/assets/logo-vita-baby.png"
            alt="Vita Baby Assessoria"
            width={604}
            height={151}
            priority
            className="h-7 sm:h-8 w-auto object-contain"
          />
          <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#af4d30]/10 text-[#af4d30] whitespace-nowrap">
            Admin
          </span>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <GlobalNotificationBell className="min-h-[42px] min-w-[42px] p-2 rounded-xl text-[#411f03] hover:bg-[#fbf9f5]" />

          <button
            type="button"
            onClick={() => (isOpen ? closeByDismiss() : openMenu())}
            aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={isOpen}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2 text-[#411f03] hover:bg-[#fbf9f5] rounded-xl transition-colors"
          >
            {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Backdrop */}
      {isOpen && (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={closeByDismiss}
          className="fixed inset-0 bg-[#411f03]/25 backdrop-blur-xs z-50 transition-opacity border-none cursor-default"
        />
      )}

      {/* Slide-in Drawer */}
      <aside
        aria-label="Menu administrativo"
        className={`fixed top-0 right-0 bottom-0 w-[280px] max-w-[85vw] bg-white z-50 shadow-2xl transform transition-transform duration-300 ease-in-out flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        }`}
      >
        <div className="min-h-[64px] px-5 border-b border-[#e4e2de] flex items-center justify-between gap-3 shrink-0">
          <Image
            src="/assets/logo-vita-baby.png"
            alt="Vita Baby Assessoria"
            width={604}
            height={151}
            className="h-7 w-auto object-contain"
          />
          <button
            type="button"
            onClick={closeByDismiss}
            aria-label="Fechar menu"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2 text-[#444840] hover:text-[#af4d30] hover:bg-[#fbf9f5] rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href) ||
                  (item.href === "/admin/agenda" &&
                    (pathname.startsWith("/admin/agendamentos") ||
                      pathname.startsWith("/admin/escalas"))) ||
                  (item.href === "/admin/servicos" &&
                    pathname.startsWith("/admin/planos"));
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={closeForNavigation}
                className={`flex items-center gap-3 px-4 py-2.5 min-h-[44px] rounded-xl text-[0.9375rem] font-medium transition-colors ${
                  isActive
                    ? "bg-[#af4d30]/10 text-[#af4d30]"
                    : "text-[#444840] hover:bg-[#fbf9f5] hover:text-[#411f03]"
                }`}
              >
                <item.icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? "text-[#af4d30]" : "text-[#7d7a75]"
                  }`}
                />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#e4e2de] shrink-0">
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-3 px-4 py-2.5 min-h-[44px] rounded-xl text-[0.9375rem] font-medium text-[#af4d30] hover:bg-[#fdf2f0] transition-colors w-full"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span>Sair</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
