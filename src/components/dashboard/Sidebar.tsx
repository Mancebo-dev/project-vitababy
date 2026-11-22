"use client";

import {
  Briefcase,
  Calendar,
  DollarSign,
  FileText,
  Handshake,
  HeartHandshake,
  Home,
  ImageIcon,
  LogOut,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  User,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/infrastructure/auth/client";

export const navItems = [
  { name: "Início", href: "/admin", icon: Home },
  { name: "Agenda & Escalas", href: "/admin/agenda", icon: Calendar },
  { name: "Clientes", href: "/admin/clientes", icon: Users },
  { name: "Serviços & Planos", href: "/admin/servicos", icon: Package },
  { name: "Contratos", href: "/admin/contratos", icon: FileText },
  { name: "Mensagens", href: "/admin/mensagens", icon: MessageSquare },
  { name: "Financeiro", href: "/admin/financeiro", icon: DollarSign },
  { name: "Depoimentos", href: "/admin/depoimentos", icon: Star },
  { name: "Galeria", href: "/admin/galeria", icon: ImageIcon },
  { name: "Assessoras", href: "/admin/assessoras", icon: HeartHandshake },
  { name: "Funcionários", href: "/admin/funcionarios", icon: Briefcase },
  { name: "Parceiros", href: "/admin/parceiros", icon: Handshake },
  { name: "Meu Perfil", href: "/admin/perfil", icon: User },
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
    window.location.href = "/login";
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
            href="/admin"
            aria-label="Ir para o início do painel"
            className="flex items-center justify-center min-h-[36px]"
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
