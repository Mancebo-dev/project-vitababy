"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const SPLASH_SESSION_KEY = "vb_splash_seen";

export function LoadingScreen() {
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const [isLoading, setIsLoading] = useState(true);
  const [skipFade, setSkipFade] = useState(false);

  useEffect(() => {
    if (!isHomePage) {
      document.body.style.overflow = "unset";
      return;
    }

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
      if (!alreadySeen) {
        sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      }
    } catch {
      // Ignora erro caso sessionStorage esteja bloqueado no contexto atual
    }

    if (alreadySeen) {
      setSkipFade(true);
      setIsLoading(false);
      document.body.style.overflow = "unset";
      return;
    }

    // Bloqueia o scroll enquanto carrega
    document.body.style.overflow = "hidden";

    // Segura a tela brevemente apenas na primeira visita à home na sessão
    const timer = setTimeout(() => {
      setIsLoading(false);
      document.body.style.overflow = "unset";
    }, 450);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = "unset";
    };
  }, [isHomePage]);

  if (!isHomePage) {
    return null;
  }

  return (
    <AnimatePresence>
      {isLoading && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: skipFade ? 0 : 0.4, ease: "easeInOut" }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#fbf9f5]"
        >
          {/* Logo — sem animação de entrada para não bloquear LCP */}
          <div className="relative flex flex-col items-center">
            <Image
              src="/assets/logo-vita-baby.png"
              alt="Vita Baby Assessoria"
              width={604}
              height={151}
              priority
              fetchPriority="high"
              className="h-[3.25rem] md:h-[4.25rem] w-auto object-contain"
              style={{ width: "auto" }}
            />

            <motion.div className="w-[120px] h-[2px] bg-[#d19a7e]/20 mt-[2rem] rounded-full overflow-hidden relative">
              <motion.div
                className="absolute top-0 left-0 h-full bg-[#d19a7e]"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: 0.4, ease: "easeInOut" }}
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
