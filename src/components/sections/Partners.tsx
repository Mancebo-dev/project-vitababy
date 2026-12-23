import { StaggerContainer } from "@/components/ui/StaggerContainer";
import { StaggerItem } from "@/components/ui/StaggerItem";
import { prisma } from "@/infrastructure/db/prisma";
import type { PartnerWithImagesDTO } from "@/utils/partners";
import { PartnersCarousel } from "./PartnersCarousel";

export async function Partners() {
  let partners: PartnerWithImagesDTO[] = [];
  try {
    partners = await prisma.partner.findMany({
      where: { active: true },
      include: {
        images: {
          orderBy: { order: "asc" },
          select: { id: true, imageUrl: true, alt: true, order: true },
        },
      },
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    });
  } catch (error) {
    console.error("Erro ao buscar parceiros:", error);
  }

  if (partners.length === 0) {
    return null;
  }

  return (
    <section
      id="parceiros"
      className="py-16 md:py-24 lg:py-28 bg-[#fbf9f5] border-y border-[#e4e2de] overflow-hidden"
    >
      <div className="w-full max-w-[1440px] mx-auto px-[1.5rem] lg:px-[7.5rem] mb-10 sm:mb-12 text-center">
        <StaggerContainer className="flex flex-col items-center">
          <StaggerItem>
            <span className="inline-block text-[11px] font-bold uppercase tracking-[0.2em] text-[#ae4d30] mb-2">
              Rede de Confiança
            </span>
          </StaggerItem>
          <StaggerItem>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-heading text-[#411f03] leading-tight tracking-tight">
              Parceiros & Publicações
            </h2>
          </StaggerItem>
          <StaggerItem>
            <p className="text-xs sm:text-sm md:text-base text-[#5c5954] max-w-2xl mx-auto mt-2.5 leading-relaxed">
              Conheça marcas, especialistas e iniciativas que compartilham do
              nosso compromisso com a saúde, a recuperação e o bem-estar.
            </p>
          </StaggerItem>
        </StaggerContainer>
      </div>

      <PartnersCarousel partners={partners} />
    </section>
  );
}
