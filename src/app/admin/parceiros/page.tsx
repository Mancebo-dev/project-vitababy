import type { Metadata } from "next";
import { prisma } from "@/infrastructure/db/prisma";
import { PartnerManager } from "./components/PartnerManager";

export const metadata: Metadata = {
  title: "Parceiros | Vita Baby Dashboard",
};

export const dynamic = "force-dynamic";

export default async function AdminParceirosPage() {
  const partners = await prisma.partner.findMany({
    include: {
      images: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: [{ order: "asc" }, { createdAt: "desc" }],
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900">
            Parceiros & Publicações
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">
            Cadastre marcas parceiras, logos, galerias com múltiplas imagens,
            links de Instagram e conteúdo personalizado exibido no site.
          </p>
        </div>
      </div>

      <PartnerManager partners={partners} />
    </div>
  );
}
