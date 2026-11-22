import type { Metadata } from "next";
import { prisma } from "@/infrastructure/db/prisma";
import { GalleryManager } from "./components/GalleryManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Galeria | Vita Baby Dashboard",
};

export default async function AdminGaleriaPage() {
  const publicImages = await prisma.publicGallery.findMany({
    orderBy: { order: "asc" },
  });

  const clientImages = await prisma.clientFile.findMany({
    where: { fileType: { contains: "image" } },
    include: { client: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-slate-900">
            Galeria do Site
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base">
            Gerencie as fotos que aparecem na galeria pública do site Vita Baby.
          </p>
        </div>
      </div>

      <GalleryManager publicImages={publicImages} clientImages={clientImages} />
    </div>
  );
}
