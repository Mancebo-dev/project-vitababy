"use client";

import {
  CalendarDays,
  CalendarRange,
  FileText,
  Image as ImageIcon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
  User,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/infrastructure/auth/client";

export const portalNavItems = [
  { name: "Agendamentos", href: "/portal", icon: CalendarDays },
  { name: "Minhas Escalas", href: "/portal/escalas", icon: CalendarRange },
  { name: "Galeria de Fotos", href: "/portal/galeria", icon: ImageIcon },
  { name: "Contratos", href: "/portal/contratos", icon: FileText },
  { name: "Exames e Arquivos", href: "/portal/exames", icon: Upload },
  { name: "Meu Perfil", href: "/portal/perfil", icon: User },
];

export function Sidebar() {
  const pathname = usePathname();
  const [isExpanded, setIsExpanded] = useState(false);

  // Collapse tablet drawer when navigating to another page
  // biome-ignore lint/correctness/useExhaustiveDependencies: Collapse tablet sidebar on route change
  useEffect(() => {
    setIsExpanded(false);
  }, [pathname]);

  const handleSignOut = async () => {
    await signOut();
    window.location.href = "/portal/login";
  };

  return (
    <>
      {isExpanded && (
        <button
          type="button"
          aria-label="Recolher menu lateral"
          onClick={() => setIsExpanded(false)}
          className="fixed inset-0 z-40 bg-[#411f03]/20 backdrop-blur-[1px] lg:hidden border-none cursor-default"
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 flex h-screen flex-col overflow-hidden border-r border-[#e4e2de] bg-white transition-all duration-300 ease-in-out ${
          isExpanded
            ? "w-[248px] shadow-xl lg:shadow-none"
            : "w-[76px] lg:w-[248px]"
        }`}
      >
        <div
          className={`border-b border-[#f0eeea] flex shrink-0 ${
            isExpanded
              ? "flex-row items-center justify-between px-4 py-4"
              : "flex-col items-center gap-2 px-2 py-3.5 lg:flex-row lg:justify-between lg:px-5 lg:py-5"
          }`}
        >
          <Link
            href="/portal"
            aria-label="Ir para o início da Área do Cliente"
            className="flex flex-col items-start justify-center min-h-[36px] gap-1"
          >
            <Image
              src="/assets/logo-vita-baby.png"
              alt="Vita Baby Assessoria"
              width={604}
              height={151}
              priority
              className={
                isExpanded
                  ? "h-8 w-auto max-w-[160px] object-contain"
                  : "h-auto w-12 object-contain lg:h-8 lg:w-auto lg:max-w-[160px]"
              }
            />
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider text-[#af4d30] ${
                isExpanded ? "inline" : "hidden lg:inline"
              }`}
            >
              Área do Cliente
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? "Recolher menu" : "Expandir menu"}
            aria-expanded={isExpanded}
            className="lg:hidden inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl text-[#444840] hover:bg-[#fbf9f5] hover:text-[#411f03] transition-colors shrink-0"
          >
            {isExpanded ? (
              <PanelLeftClose className="w-5 h-5" />
            ) : (
              <PanelLeftOpen className="w-5 h-5" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 lg:px-3 flex flex-col gap-1">
          {portalNavItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                title={item.name}
                aria-label={item.name}
                className={`flex items-center rounded-xl text-[0.9375rem] font-medium transition-colors min-h-[44px] ${
                  isExpanded
                    ? "justify-start gap-3 px-3.5 py-2.5"
                    : "justify-center px-2 py-2.5 lg:justify-start lg:gap-3 lg:px-3.5"
                } ${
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
                <span
                  className={`whitespace-nowrap ${
                    isExpanded ? "inline" : "hidden lg:inline"
                  }`}
                >
                  {item.name}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 lg:p-3 border-t border-[#e4e2de] shrink-0">
          <button
            type="button"
            onClick={handleSignOut}
            title="Sair"
            aria-label="Sair"
            className={`flex items-center rounded-xl text-[0.9375rem] font-medium text-[#af4d30] hover:bg-[#fdf2f0] transition-colors w-full min-h-[44px] ${
              isExpanded
                ? "justify-start gap-3 px-3.5 py-2.5"
                : "justify-center px-2 py-2.5 lg:justify-start lg:gap-3 lg:px-3.5"
            }`}
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span
              className={`whitespace-nowrap ${
                isExpanded ? "inline" : "hidden lg:inline"
              }`}
            >
              Sair
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
