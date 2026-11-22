"use client";

import { motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#sobre", label: "Sobre" },
  { href: "/#servicos", label: "Serviços" },
  { href: "/#planos", label: "Planos" },
  { href: "/galeria", label: "Galeria" },
  { href: "/#depoimentos", label: "Depoimentos" },
  { href: "/#contato", label: "Contato" },
] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const hasPushedStateRef = useRef(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const openDrawer = useCallback(() => {
    setIsOpen(true);
    if (!hasPushedStateRef.current) {
      const currentState =
        typeof window.history.state === "object" &&
        window.history.state !== null
          ? window.history.state
          : {};
      window.history.pushState({ ...currentState, vbNavOpen: true }, "");
      hasPushedStateRef.current = true;
    }
  }, []);

  const closeDrawer = useCallback((fromNavigation = false) => {
    if (
      !fromNavigation &&
      hasPushedStateRef.current &&
      window.history.state?.vbNavOpen
    ) {
      hasPushedStateRef.current = false;
      setIsOpen(false);
      window.history.back();
      return;
    }
    hasPushedStateRef.current = false;
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handlePopState = () => {
      hasPushedStateRef.current = false;
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
      }
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeDrawer]);

  return (
    <>
      <motion.header
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.21, 0.47, 0.32, 0.98] }}
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ${scrolled ? "bg-[#fbf9f5]/95 backdrop-blur-sm shadow-sm py-[0.5rem]" : "bg-transparent py-[1rem]"}`}
      >
        <div className="w-full max-w-[1440px] mx-auto px-[1.5rem] lg:px-[3.5rem] xl:px-[7.5rem] h-[5rem] flex items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center shrink-0">
            <Image
              src="/assets/logo-vita-baby.png"
              alt="Vita Baby Assessoria"
              width={604}
              height={151}
              priority
              className="h-[2.25rem] md:h-[2.75rem] w-auto object-contain"
              style={{ width: "auto" }}
            />
          </Link>

          {/* Desktop Nav */}
          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-[1.25rem] xl:gap-[2.25rem]"
          >
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap text-[0.9375rem] xl:text-[1rem] font-medium text-[#444840] hover:text-[#af4d30] transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* CTA Button */}
          <div className="hidden lg:block shrink-0">
            <Link href="/agendamento">
              <Button className="rounded-full px-[1.5rem] h-[3rem] bg-[#af4d30] text-white hover:bg-[#af4d30]/90 font-semibold shadow-md text-[0.875rem]">
                Agendar Assessoria
              </Button>
            </Link>
          </div>

          {/* Mobile & Tablet Menu Toggle */}
          <button
            type="button"
            onClick={() => (isOpen ? closeDrawer() : openDrawer())}
            aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={isOpen}
            aria-controls="mobile-nav-drawer"
            className="lg:hidden p-[0.5rem] text-[#411f03] hover:text-[#af4d30] transition-colors z-50"
          >
            {isOpen ? (
              <X className="w-[2rem] h-[2rem]" aria-hidden="true" />
            ) : (
              <Menu className="w-[2rem] h-[2rem]" aria-hidden="true" />
            )}
          </button>
        </div>
      </motion.header>

      {/* Mobile & Tablet Nav Overlay */}
      {isOpen && (
        <button
          type="button"
          aria-label="Fechar menu"
          className="lg:hidden fixed inset-0 bg-[#411f03]/20 backdrop-blur-sm z-40 transition-opacity border-none cursor-default"
          onClick={() => closeDrawer()}
        />
      )}

      {/* Mobile & Tablet Nav Drawer */}
      <div
        id="mobile-nav-drawer"
        aria-hidden={!isOpen}
        className={`lg:hidden fixed top-0 right-0 bottom-0 w-[280px] bg-white z-40 transform transition-[transform,visibility] duration-300 ease-in-out flex flex-col shadow-2xl ${
          isOpen
            ? "translate-x-0 visible"
            : "translate-x-full invisible pointer-events-none"
        }`}
      >
        <div className="h-[5rem] px-[1.5rem] border-b border-[#e4e2de] flex items-center justify-between mt-[5rem]">
          <span className="font-heading font-bold text-[1.125rem] text-[#411f03]">
            Menu
          </span>
        </div>

        <nav
          aria-label="Menu de navegação móvel"
          className="flex-1 overflow-y-auto p-[1.5rem] flex flex-col gap-[0.5rem]"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => closeDrawer(true)}
              className="flex items-center gap-[0.75rem] px-[1.25rem] py-[1rem] rounded-xl text-[0.9375rem] font-medium transition-colors text-[#444840] hover:bg-[#fbf9f5] hover:text-[#af4d30]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="p-[1.5rem] border-t border-[#e4e2de]">
          <Link href="/agendamento" onClick={() => closeDrawer(true)}>
            <Button className="w-full rounded-xl h-[3.5rem] bg-[#af4d30] text-white hover:bg-[#af4d30]/90 font-semibold shadow-md text-[0.9375rem]">
              Agendar Assessoria
            </Button>
          </Link>
        </div>
      </div>
    </>
  );
}
