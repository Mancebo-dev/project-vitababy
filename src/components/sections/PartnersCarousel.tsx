"use client";

import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Images,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatInstagramHandle,
  getPartnerGalleryImages,
  hasDedicatedPartnerLogo,
  normalizeExternalUrl,
  normalizeInstagramUrl,
  type PartnerWithImagesDTO,
} from "@/utils/partners";

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  );
}

function PartnerShowcaseCard({
  partner,
  onOpenLightbox,
}: {
  partner: PartnerWithImagesDTO;
  onOpenLightbox: (partner: PartnerWithImagesDTO, startIndex: number) => void;
}) {
  const gallery = getPartnerGalleryImages(partner);
  const [slideIndex, setSlideIndex] = useState(0);
  const hasMultiple = gallery.length > 1;
  const activeImg = gallery[slideIndex] || gallery[0];
  const showLogo = hasDedicatedPartnerLogo(partner);

  const igUrl = normalizeInstagramUrl(partner.instagram);
  const igHandle = formatInstagramHandle(partner.instagram);
  const extUrl = normalizeExternalUrl(partner.link);
  const primaryUrl = extUrl || igUrl;
  const ctaText =
    partner.ctaLabel?.trim() ||
    (extUrl
      ? "Conhecer parceiro"
      : igUrl
        ? "Ver no Instagram"
        : "Ver detalhes");

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSlideIndex((prev) => (prev + 1) % gallery.length);
  };

  return (
    <article className="group bg-white border border-[#e8dfd7] rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:border-[#d19a7e] transition-all duration-300 flex flex-col h-full">
      {/* Editorial 16:10 Media Frame */}
      <div className="relative aspect-[16/10] w-full bg-[#f5f1ec] overflow-hidden">
        {activeImg && (
          <button
            type="button"
            onClick={() => onOpenLightbox(partner, slideIndex)}
            aria-label={`Ampliar imagens de ${partner.name}`}
            className="w-full h-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ae4d30]"
          >
            {/* biome-ignore lint/performance/noImgElement: Dynamic partner images (base64 or URL) */}
            <img
              src={activeImg.imageUrl}
              alt={activeImg.alt || partner.name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </button>
        )}

        {/* Category pill (only when set) */}
        {partner.category && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/95 text-[#411f03] border border-[#e4e2de] shadow-xs pointer-events-none">
            {partner.category}
          </span>
        )}

        {/* Multi-image badge & inline controls */}
        {hasMultiple && (
          <>
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#411f03]/75 text-white backdrop-blur-xs pointer-events-none">
              <Images className="w-3 h-3" />
              {slideIndex + 1}/{gallery.length}
            </span>

            <button
              type="button"
              onClick={handlePrev}
              aria-label="Imagem anterior"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#411f03] shadow-sm flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Próxima imagem"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#411f03] shadow-sm flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
              {gallery.map((img, idx) => (
                <span
                  key={img.id}
                  className={`h-1.5 rounded-full transition-all shadow-xs ${
                    idx === slideIndex ? "w-5 bg-white" : "w-1.5 bg-white/60"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Editorial Body */}
      <div className="p-5 flex-1 flex flex-col gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {showLogo && (
            <div className="w-11 h-11 rounded-xl border border-[#ece4dc] bg-[#fbf9f5] p-1.5 shrink-0 flex items-center justify-center">
              {/* biome-ignore lint/performance/noImgElement: Dynamic partner brand logo */}
              <img
                src={partner.logoUrl}
                alt={`Logo ${partner.name}`}
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <h3 className="font-heading text-lg font-bold text-[#411f03] leading-snug line-clamp-2 min-w-0">
            {partner.name}
          </h3>
        </div>

        {partner.description && (
          <p className="text-sm text-[#5c5954] leading-relaxed line-clamp-2">
            {partner.description}
          </p>
        )}

        {/* Footer Actions */}
        <div className="mt-auto pt-3 border-t border-[#f0eae3] flex items-center justify-between gap-2">
          {primaryUrl ? (
            <a
              href={primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-[#ae4d30] hover:bg-[#964228] text-white text-xs font-semibold transition-colors flex-1"
            >
              <span>{ctaText}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onOpenLightbox(partner, slideIndex)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-[#f5efe9] hover:bg-[#ae4d30] text-[#411f03] hover:text-white text-xs font-semibold transition-colors flex-1 cursor-pointer"
            >
              <Images className="w-3.5 h-3.5 shrink-0" />
              <span>{hasMultiple ? "Ver galeria" : "Ampliar imagem"}</span>
            </button>
          )}

          {igUrl && extUrl && (
            <a
              href={igUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Instagram de ${partner.name}${igHandle ? ` (${igHandle})` : ""}`}
              title={igHandle || "Instagram"}
              className="inline-flex items-center justify-center w-[42px] h-[42px] rounded-xl border border-[#e8dfd7] bg-[#fbf9f5] hover:bg-[#ae4d30]/10 hover:border-[#ae4d30]/40 text-[#411f03] hover:text-[#ae4d30] transition-colors shrink-0"
            >
              <InstagramIcon className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function PartnersCarousel({
  partners,
}: {
  partners: PartnerWithImagesDTO[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [lightboxState, setLightboxState] = useState<{
    partner: PartnerWithImagesDTO;
    index: number;
  } | null>(null);

  const useGridLayout = partners.length <= 3;

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({
        left: direction === "left" ? -380 : 380,
        behavior: "smooth",
      });
    }
  };

  const closeLightbox = useCallback(() => setLightboxState(null), []);

  useEffect(() => {
    if (!lightboxState) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const gallery = getPartnerGalleryImages(lightboxState.partner);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      if (gallery.length > 1) {
        if (e.key === "ArrowLeft") {
          setLightboxState((prev) =>
            prev
              ? {
                  ...prev,
                  index: (prev.index - 1 + gallery.length) % gallery.length,
                }
              : null,
          );
        } else if (e.key === "ArrowRight") {
          setLightboxState((prev) =>
            prev ? { ...prev, index: (prev.index + 1) % gallery.length } : null,
          );
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxState, closeLightbox]);

  const lightboxGallery = lightboxState
    ? getPartnerGalleryImages(lightboxState.partner)
    : [];
  const lightboxImage = lightboxState
    ? lightboxGallery[lightboxState.index] || lightboxGallery[0]
    : null;
  const lightboxIgUrl = lightboxState
    ? normalizeInstagramUrl(lightboxState.partner.instagram)
    : null;
  const lightboxIgHandle = lightboxState
    ? formatInstagramHandle(lightboxState.partner.instagram)
    : null;
  const lightboxExtUrl = lightboxState
    ? normalizeExternalUrl(lightboxState.partner.link)
    : null;

  return (
    <div className="relative w-full">
      {useGridLayout ? (
        <div
          className={`w-full max-w-[1440px] mx-auto px-[1.5rem] lg:px-[7.5rem] grid gap-5 sm:gap-6 ${
            partners.length === 1
              ? "grid-cols-1 max-w-xl"
              : partners.length === 2
                ? "grid-cols-1 md:grid-cols-2 max-w-4xl"
                : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {partners.map((partner) => (
            <PartnerShowcaseCard
              key={partner.id}
              partner={partner}
              onOpenLightbox={(p, idx) =>
                setLightboxState({ partner: p, index: idx })
              }
            />
          ))}
        </div>
      ) : (
        <>
          <div className="hidden md:flex justify-end items-center gap-2 mb-4 px-[1.5rem] lg:px-[7.5rem] max-w-[1440px] mx-auto">
            <button
              type="button"
              onClick={() => scroll("left")}
              aria-label="Parceiro anterior"
              className="w-10 h-10 rounded-full border border-[#e4e2de] bg-white hover:bg-[#f5f3ef] text-[#411f03] flex items-center justify-center shadow-xs transition-all cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => scroll("right")}
              aria-label="Próximo parceiro"
              className="w-10 h-10 rounded-full border border-[#e4e2de] bg-white hover:bg-[#f5f3ef] text-[#411f03] flex items-center justify-center shadow-xs transition-all cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex gap-5 sm:gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth px-[1.5rem] lg:px-[7.5rem] max-w-[1440px] mx-auto py-2 no-scrollbar"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {partners.map((partner) => (
              <div
                key={partner.id}
                className="flex-shrink-0 w-[86vw] max-w-[360px] snap-start"
              >
                <PartnerShowcaseCard
                  partner={partner}
                  onOpenLightbox={(p, idx) =>
                    setLightboxState({ partner: p, index: idx })
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}

      {/* Editorial Lightbox Modal */}
      {lightboxState && lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxState.partner.name}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        >
          <button
            type="button"
            aria-label="Fechar visualização"
            onClick={closeLightbox}
            className="absolute inset-0 w-full h-full cursor-default"
          />

          <div className="relative z-10 w-full max-w-4xl max-h-[92dvh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#eee7e0] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {hasDedicatedPartnerLogo(lightboxState.partner) && (
                  <div className="w-9 h-9 rounded-lg border border-[#ece4dc] bg-[#fbf9f5] p-1 shrink-0 flex items-center justify-center">
                    {/* biome-ignore lint/performance/noImgElement: Dynamic partner logo */}
                    <img
                      src={lightboxState.partner.logoUrl}
                      alt={`Logo ${lightboxState.partner.name}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  {lightboxState.partner.category && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#ae4d30] block">
                      {lightboxState.partner.category}
                    </span>
                  )}
                  <h3 className="font-heading font-bold text-[#411f03] text-base sm:text-lg truncate">
                    {lightboxState.partner.name}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="relative bg-[#1b1613] flex items-center justify-center min-h-[240px] max-h-[60dvh]">
                {/* biome-ignore lint/performance/noImgElement: Full-resolution lightbox preview */}
                <img
                  src={lightboxImage.imageUrl}
                  alt={lightboxImage.alt || lightboxState.partner.name}
                  className="max-h-[60dvh] w-auto max-w-full object-contain"
                />

                {lightboxGallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev
                            ? {
                                ...prev,
                                index:
                                  (prev.index - 1 + lightboxGallery.length) %
                                  lightboxGallery.length,
                              }
                            : null,
                        )
                      }
                      aria-label="Foto anterior"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-[#411f03] shadow-lg flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev
                            ? {
                                ...prev,
                                index:
                                  (prev.index + 1) % lightboxGallery.length,
                              }
                            : null,
                        )
                      }
                      aria-label="Próxima foto"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-[#411f03] shadow-lg flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-xs font-semibold">
                      {lightboxState.index + 1} / {lightboxGallery.length}
                    </span>
                  </>
                )}
              </div>

              {lightboxGallery.length > 1 && (
                <div className="flex gap-2 p-3 overflow-x-auto bg-[#fbf9f5] border-b border-[#eee7e0]">
                  {lightboxGallery.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev ? { ...prev, index: idx } : null,
                        )
                      }
                      className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                        idx === lightboxState.index
                          ? "border-[#ae4d30] ring-2 ring-[#ae4d30]/20"
                          : "border-transparent opacity-65 hover:opacity-100"
                      }`}
                    >
                      {/* biome-ignore lint/performance/noImgElement: Thumbnail strip */}
                      <img
                        src={img.imageUrl}
                        alt={`Miniatura ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {(lightboxState.partner.description ||
                lightboxIgUrl ||
                lightboxExtUrl) && (
                <div className="p-4 sm:p-6 space-y-4">
                  {lightboxState.partner.description && (
                    <p className="text-sm sm:text-base text-[#444840] leading-relaxed whitespace-pre-line">
                      {lightboxState.partner.description}
                    </p>
                  )}

                  {(lightboxIgUrl || lightboxExtUrl) && (
                    <div className="flex flex-wrap gap-2.5">
                      {lightboxExtUrl && (
                        <a
                          href={lightboxExtUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#ae4d30] hover:bg-[#964228] text-white text-sm font-semibold transition-colors"
                        >
                          <span>
                            {lightboxState.partner.ctaLabel ||
                              "Conhecer parceiro"}
                          </span>
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      )}
                      {lightboxIgUrl && (
                        <a
                          href={lightboxIgUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-[#e4e2de] bg-[#fbf9f5] hover:bg-[#ae4d30]/10 text-[#411f03] text-sm font-semibold transition-colors"
                        >
                          <InstagramIcon className="w-4 h-4 text-[#ae4d30]" />
                          <span>{lightboxIgHandle || "Instagram"}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
