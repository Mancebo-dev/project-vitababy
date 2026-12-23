"use client";

import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  formatInstagramHandle,
  getPartnerGalleryImages,
  hasDedicatedPartnerLogo,
  normalizeExternalUrl,
  normalizeInstagramUrl,
  type PartnerWithImagesDTO,
} from "@/utils/partners";
import {
  createPartnerAction,
  deletePartner,
  reorderPartnersAction,
  togglePartnerActive,
  updatePartnerAction,
} from "../actions";

const CATEGORY_PRESETS = [
  "Saúde",
  "Pediatria",
  "Bem-estar",
  "Fotografia",
  "Convênio",
  "Maternidade",
];

type PendingImageItem = {
  tempId: string;
  file: File;
  previewUrl: string;
};

type ExistingImageItem = {
  id: string;
  imageUrl: string;
  order: number;
};

type GalleryDraftItem =
  | { kind: "existing"; id: string; src: string }
  | { kind: "new"; tempId: string; src: string; file: File };

/**
 * Lightweight client-side resize/compress so phone photos stay sharp (max 1600px)
 * while keeping uploads fast and database rows lean.
 */
async function optimizeImageFile(
  file: File,
  maxDimension = 1600,
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
    return file;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { width, height } = img;
      const shouldResize = width > maxDimension || height > maxDimension;

      if (!shouldResize && file.size <= 350 * 1024) {
        resolve(file);
        return;
      }

      const ratio = shouldResize
        ? Math.min(maxDimension / width, maxDimension / height)
        : 1;
      const targetW = Math.round(width * ratio);
      const targetH = Math.round(height * ratio);

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outType = file.type === "image/png" ? "image/png" : "image/webp";
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const ext = outType === "image/png" ? "png" : "webp";
          const safeName = file.name.replace(/\.[^.]+$/, "");
          resolve(
            new File([blob], `${safeName}.${ext}`, {
              type: outType,
              lastModified: Date.now(),
            }),
          );
        },
        outType,
        0.86,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function InstagramMiniIcon({ className }: { className?: string }) {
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

export function PartnerManager({
  partners,
}: {
  partners: PartnerWithImagesDTO[];
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] =
    useState<PartnerWithImagesDTO | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  // Form states
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [instagram, setInstagram] = useState("");
  const [link, setLink] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [active, setActive] = useState(true);

  // Logo state
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);

  // Multi-image gallery state (keeps existing + newly uploaded in unified order)
  const [galleryItems, setGalleryItems] = useState<GalleryDraftItem[]>([]);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setEditingPartner(null);
    setName("");
    setCategory("");
    setDescription("");
    setInstagram("");
    setLink("");
    setCtaLabel("");
    setActive(true);
    setLogoPreview(null);
    setLogoFile(null);
    setRemoveLogo(false);
    setGalleryItems([]);
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (partner: PartnerWithImagesDTO) => {
    setEditingPartner(partner);
    setName(partner.name || "");
    setCategory(partner.category || "");
    setDescription(partner.description || "");
    setInstagram(partner.instagram || "");
    setLink(partner.link || "");
    setCtaLabel(partner.ctaLabel || "");
    setActive(partner.active);
    setLogoFile(null);
    setRemoveLogo(false);
    setLogoPreview(hasDedicatedPartnerLogo(partner) ? partner.logoUrl : null);

    const existing: ExistingImageItem[] =
      partner.images && partner.images.length > 0
        ? [...partner.images].sort((a, b) => a.order - b.order)
        : partner.logoUrl
          ? [{ id: "__legacy__", imageUrl: partner.logoUrl, order: 0 }]
          : [];

    setGalleryItems(
      existing
        .filter((img) => img.id !== "__legacy__")
        .map((img) => ({ kind: "existing", id: img.id, src: img.imageUrl })),
    );
    setModalOpen(true);
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    setOptimizing(true);
    try {
      const optimized = await optimizeImageFile(raw, 600);
      setLogoFile(optimized);
      setRemoveLogo(false);
      setLogoPreview(URL.createObjectURL(optimized));
    } finally {
      setOptimizing(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleGalleryFilesAdd = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    setOptimizing(true);
    try {
      const additions: PendingImageItem[] = [];
      for (const file of rawFiles) {
        const optimized = await optimizeImageFile(file, 1600);
        additions.push({
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file: optimized,
          previewUrl: URL.createObjectURL(optimized),
        });
      }

      setGalleryItems((prev) => [
        ...prev,
        ...additions.map((item) => ({
          kind: "new" as const,
          tempId: item.tempId,
          src: item.previewUrl,
          file: item.file,
        })),
      ]);
    } finally {
      setOptimizing(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const moveGalleryItem = (index: number, direction: -1 | 1) => {
    setGalleryItems((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  };

  const removeGalleryItem = (index: number) => {
    setGalleryItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert("Informe o nome do parceiro ou título da publicação.");
      return;
    }

    const hasAnyMedia =
      galleryItems.length > 0 ||
      Boolean(logoFile) ||
      Boolean(logoPreview && !removeLogo) ||
      Boolean(
        editingPartner &&
          editingPartner.images.length === 0 &&
          editingPartner.logoUrl &&
          !removeLogo,
      );

    if (!hasAnyMedia) {
      alert("Adicione pelo menos uma imagem da publicação ou a logo da marca.");
      return;
    }

    setIsSaving(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("category", category.trim());
      fd.append("description", description.trim());
      fd.append("instagram", instagram.trim());
      fd.append("link", link.trim());
      fd.append("ctaLabel", ctaLabel.trim());
      fd.append("active", String(active));

      if (logoFile) {
        fd.append("logoFile", logoFile);
      }

      const keptIds: string[] = [];
      for (const item of galleryItems) {
        if (item.kind === "existing") {
          keptIds.push(item.id);
        } else {
          fd.append("imageFiles", item.file);
        }
      }

      if (editingPartner) {
        fd.append("id", editingPartner.id);
        fd.append("order", String(editingPartner.order));
        fd.append("removeLogo", String(removeLogo));
        fd.append("keptImageIds", JSON.stringify(keptIds));
        await updatePartnerAction(fd);
      } else {
        fd.append("order", String(partners.length));
        await createPartnerAction(fd);
      }

      setModalOpen(false);
      resetForm();
      router.refresh();
    } catch (err) {
      console.error(err);
      alert(
        err instanceof Error
          ? err.message
          : "Erro ao salvar parceiro/publicação.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (partner: PartnerWithImagesDTO) => {
    setBusyId(partner.id);
    try {
      await togglePartnerActive(partner.id, !partner.active);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleMovePartner = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= partners.length) return;
    const ordered = [...partners];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);
    setBusyId(moved.id);
    try {
      await reorderPartnersAction(ordered.map((p) => p.id));
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (partner: PartnerWithImagesDTO) => {
    if (
      !confirm(
        `Remover "${partner.name}" e todas as suas imagens do site? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    setBusyId(partner.id);
    try {
      await deletePartner(partner.id);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = partners.filter((p) => p.active).length;
  const hiddenCount = partners.length - activeCount;

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q),
    );
  }, [partners, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
          <div className="text-sm text-slate-600 shrink-0">
            <span className="font-bold text-slate-900">{partners.length}</span>{" "}
            {partners.length === 1 ? "publicação" : "publicações"}{" "}
            <span className="text-slate-400">
              ({activeCount} ativa{activeCount === 1 ? "" : "s"}
              {hiddenCount > 0 ? ` · ${hiddenCount} oculta` : ""})
            </span>
          </div>

          {partners.length > 0 && (
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar parceiro ou categoria..."
                className="pl-9 h-9 text-sm bg-slate-50 border-slate-200"
              />
            </div>
          )}
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
          className="bg-[#ae4d30] hover:bg-[#964228] text-white gap-2 min-h-[42px] px-4 w-full md:w-auto shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Parceiro / Publicação
        </Button>
      </div>

      {/* Cards Grid */}
      {filteredPartners.length === 0 ? (
        <div className="py-14 px-6 text-center text-slate-500 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <Images className="w-10 h-10 mx-auto text-slate-300" />
          <p className="font-semibold text-slate-800">
            {partners.length === 0
              ? "Nenhum parceiro ou publicação cadastrada."
              : "Nenhum resultado encontrado para a busca."}
          </p>
          <p className="text-xs sm:text-sm text-slate-500">
            Adicione a logo, fotos da publicação (uma ou várias), descrição e
            links do Instagram ou site.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {filteredPartners.map((partner) => {
            const realIndex = partners.findIndex((p) => p.id === partner.id);
            const gallery = getPartnerGalleryImages(partner);
            const coverSrc = gallery[0]?.imageUrl || partner.logoUrl;
            const showLogo = hasDedicatedPartnerLogo(partner);
            const igUrl = normalizeInstagramUrl(partner.instagram);
            const igHandle = formatInstagramHandle(partner.instagram);
            const extUrl = normalizeExternalUrl(partner.link);
            const isBusy = busyId === partner.id;

            return (
              <article
                key={partner.id}
                className={`bg-white rounded-2xl border overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col ${
                  partner.active
                    ? "border-slate-200"
                    : "border-slate-200 opacity-75"
                }`}
              >
                {/* Clean Editorial Cover (16:10) */}
                <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                  {coverSrc && (
                    // biome-ignore lint/performance/noImgElement: Dynamic base64 or uploaded image preview
                    <img
                      src={coverSrc}
                      alt={partner.name}
                      className="w-full h-full object-cover"
                    />
                  )}

                  {/* Top subtle badges */}
                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full backdrop-blur-xs shadow-xs ${
                        partner.active
                          ? "bg-emerald-600/90 text-white"
                          : "bg-slate-800/85 text-white"
                      }`}
                    >
                      {partner.active ? "Publicado" : "Oculto"}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/65 text-white backdrop-blur-xs">
                      <Images className="w-3 h-3" />
                      {gallery.length}{" "}
                      {gallery.length === 1 ? "imagem" : "imagens"}
                    </span>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {showLogo && (
                      <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center p-1">
                        {/* biome-ignore lint/performance/noImgElement: Dynamic base64 logo */}
                        <img
                          src={partner.logoUrl}
                          alt={`Logo ${partner.name}`}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      {partner.category && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#ae4d30]">
                          {partner.category}
                        </span>
                      )}
                      <h3 className="font-bold text-slate-900 text-base leading-snug break-words">
                        {partner.name}
                      </h3>
                    </div>
                  </div>

                  {partner.description && (
                    <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
                      {partner.description}
                    </p>
                  )}

                  {/* Links */}
                  {(igUrl || extUrl) && (
                    <div className="flex flex-wrap gap-1.5">
                      {igUrl && (
                        <a
                          href={igUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-pink-50 text-pink-700 border border-pink-100 hover:bg-pink-100 transition-colors"
                        >
                          <InstagramMiniIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[140px]">
                            {igHandle || "Instagram"}
                          </span>
                        </a>
                      )}
                      {extUrl && (
                        <a
                          href={extUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{partner.ctaLabel || "Link externo"}</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Footer Controls (Always visible on mobile & desktop) */}
                  <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={partner.active}
                        disabled={isBusy}
                        aria-label={
                          partner.active
                            ? `Ocultar ${partner.name}`
                            : `Publicar ${partner.name}`
                        }
                        onCheckedChange={() => handleToggleActive(partner)}
                      />
                      <span className="text-xs font-medium text-slate-600">
                        {partner.active ? "Ativo" : "Oculto"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {!searchQuery && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy || realIndex <= 0}
                            onClick={() => handleMovePartner(realIndex, -1)}
                            aria-label="Mover para antes"
                            title="Mover para antes"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              isBusy || realIndex >= partners.length - 1
                            }
                            onClick={() => handleMovePartner(realIndex, 1)}
                            aria-label="Mover para depois"
                            title="Mover para depois"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => openEditModal(partner)}
                        className="h-9 gap-1 text-xs"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </Button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(partner)}
                        aria-label={`Excluir ${partner.name}`}
                        title="Excluir"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-2xl lg:max-w-3xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg sm:text-xl text-slate-900">
              {editingPartner
                ? `Editar: ${editingPartner.name}`
                : "Novo Parceiro / Publicação"}
            </DialogTitle>
            <DialogDescription>
              Personalize a apresentação, adicione a logo da marca, várias
              imagens em galeria e os links de contato.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5 pt-2">
            {/* Identidade & Texto */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="partner-name">
                  Nome do Parceiro ou Título da Publicação *
                </Label>
                <Input
                  id="partner-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Clínica Pediátrica Acolher"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="partner-category">Categoria (Opcional)</Label>
                <Input
                  id="partner-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Ex: Saúde, Pediatria, Bem-estar, Convênio..."
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {CATEGORY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCategory(preset)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        category === preset
                          ? "bg-[#ae4d30] text-white border-[#ae4d30]"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="partner-description">
                  Descrição Curta (Opcional)
                </Label>
                <Textarea
                  id="partner-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Apresente a parceria, benefício exclusivo ou resumo desta publicação..."
                  className="text-base md:text-sm"
                />
              </div>
            </div>

            {/* Logo da Marca (Opcional) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                    Logo da Marca (Opcional)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Exibida ao lado do nome do parceiro no site (preferência
                    PNG/WebP fundo claro ou transparente).
                  </span>
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={optimizing}
                  onClick={() => logoInputRef.current?.click()}
                  className="bg-white gap-1.5 w-full sm:w-auto"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {logoPreview ? "Trocar Logo" : "Enviar Logo"}
                </Button>
              </div>

              {logoPreview && (
                <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg p-2.5 w-fit">
                  <div className="w-12 h-12 rounded-lg border border-slate-100 bg-white overflow-hidden flex items-center justify-center p-1">
                    {/* biome-ignore lint/performance/noImgElement: Local preview data/object URL */}
                    <img
                      src={logoPreview}
                      alt="Prévia da logo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLogoPreview(null);
                      setLogoFile(null);
                      setRemoveLogo(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline pr-2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remover logo
                  </button>
                </div>
              )}
            </div>

            {/* Galeria de Imagens (Múltiplas!) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                    Imagens da Publicação ({galleryItems.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Você pode selecionar várias imagens de uma vez. A primeira é
                    usada como capa no site.
                  </span>
                </div>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleGalleryFilesAdd}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={optimizing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="bg-white gap-1.5 w-full sm:w-auto"
                >
                  <ImagePlus className="w-4 h-4 text-[#ae4d30]" />
                  {optimizing ? "Otimizando..." : "Adicionar Imagens"}
                </Button>
              </div>

              {galleryItems.length === 0 ? (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="w-full py-8 px-4 rounded-xl border-2 border-dashed border-slate-300 bg-white hover:border-[#ae4d30]/50 text-center text-slate-500 transition-colors cursor-pointer"
                >
                  <Images className="w-7 h-7 mx-auto mb-1.5 text-slate-400" />
                  <p className="text-xs sm:text-sm font-medium text-slate-700">
                    Clique para selecionar uma ou várias fotos
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Compressão automática para carregamento rápido no site
                  </p>
                </button>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {galleryItems.map((item, index) => (
                    <div
                      key={item.kind === "existing" ? item.id : item.tempId}
                      className="relative rounded-xl overflow-hidden border border-slate-200 bg-white aspect-[16/10] group"
                    >
                      {/* biome-ignore lint/performance/noImgElement: Local preview / base64 image */}
                      <img
                        src={item.src}
                        alt={`Imagem ${index + 1}`}
                        className="w-full h-full object-cover"
                      />

                      {index === 0 && (
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#ae4d30] text-white text-[10px] font-bold uppercase shadow-xs">
                          Capa
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => removeGalleryItem(index)}
                        aria-label={`Remover imagem ${index + 1}`}
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>

                      {galleryItems.length > 1 && (
                        <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveGalleryItem(index, -1)}
                            aria-label="Mover imagem para esquerda"
                            className="w-7 h-7 rounded-md bg-black/65 text-white flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-semibold">
                            {index + 1}/{galleryItems.length}
                          </span>
                          <button
                            type="button"
                            disabled={index === galleryItems.length - 1}
                            onClick={() => moveGalleryItem(index, 1)}
                            aria-label="Mover imagem para direita"
                            className="w-7 h-7 rounded-md bg-black/65 text-white flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Links & Personalização do Botão */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="partner-instagram">
                  Instagram do Parceiro (Opcional)
                </Label>
                <Input
                  id="partner-instagram"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@parceiro ou https://instagram.com/..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partner-link">
                  Site / WhatsApp / Link Externo (Opcional)
                </Label>
                <Input
                  id="partner-link"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://site-do-parceiro.com.br"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partner-cta">
                  Texto do Botão Principal (Opcional)
                </Label>
                <Input
                  id="partner-cta"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Ex: Conhecer parceiro, Ver catálogo..."
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 self-end min-h-[44px]">
                <label
                  htmlFor="partner-active-switch"
                  className="text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Publicar no site
                </label>
                <Switch
                  id="partner-active-switch"
                  checked={active}
                  onCheckedChange={setActive}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="w-full sm:w-auto min-h-[42px]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSaving || optimizing}
                className="bg-[#ae4d30] hover:bg-[#964228] text-white w-full sm:w-auto min-h-[42px] px-6"
              >
                {isSaving
                  ? "Salvando..."
                  : editingPartner
                    ? "Salvar Alterações"
                    : "Publicar Parceiro"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
