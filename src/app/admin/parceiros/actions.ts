"use server";

import { revalidatePath } from "next/cache";
import { getAdminSessionOrNull } from "@/infrastructure/auth/require-admin";
import { prisma } from "@/infrastructure/db/prisma";
import { normalizeExternalUrl, normalizeInstagramUrl } from "@/utils/partners";

async function ensureAdmin() {
  const admin = await getAdminSessionOrNull();
  if (!admin) {
    throw new Error("Acesso não autorizado.");
  }
  return admin;
}

async function fileToDataUrl(file: File): Promise<string> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("Apenas arquivos de imagem são permitidos.");
  }
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const mimeType = file.type || "image/jpeg";
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

function revalidatePartnerPages() {
  revalidatePath("/admin/parceiros");
  revalidatePath("/");
}

export async function createPartnerAction(formData: FormData) {
  await ensureAdmin();

  const name = String(formData.get("name") || "").trim();
  if (!name) {
    throw new Error(
      "O nome do parceiro ou título da publicação é obrigatório.",
    );
  }

  const category = String(formData.get("category") || "").trim() || null;
  const description = String(formData.get("description") || "").trim() || null;
  const rawInstagram = String(formData.get("instagram") || "").trim();
  const rawLink = String(formData.get("link") || "").trim();
  const ctaLabel = String(formData.get("ctaLabel") || "").trim() || null;
  const active = formData.get("active") !== "false";
  const parsedOrder = Number.parseInt(String(formData.get("order") || "0"), 10);
  const order = Number.isFinite(parsedOrder) ? parsedOrder : 0;

  const instagram = rawInstagram ? normalizeInstagramUrl(rawInstagram) : null;
  const link = rawLink ? normalizeExternalUrl(rawLink) : null;

  const logoFile = formData.get("logoFile");
  const imageFiles = formData
    .getAll("imageFiles")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  let logoDataUrl: string | null = null;
  if (logoFile instanceof File && logoFile.size > 0) {
    logoDataUrl = await fileToDataUrl(logoFile);
  }

  const galleryDataUrls: string[] = [];
  for (const file of imageFiles) {
    galleryDataUrls.push(await fileToDataUrl(file));
  }

  const finalLogoUrl = logoDataUrl || galleryDataUrls[0];
  if (!finalLogoUrl) {
    throw new Error(
      "Envie ao menos uma imagem da publicação ou a logo do parceiro.",
    );
  }

  await prisma.partner.create({
    data: {
      name,
      category,
      description,
      instagram,
      link,
      ctaLabel,
      logoUrl: finalLogoUrl,
      active,
      order,
      images:
        galleryDataUrls.length > 0
          ? {
              create: galleryDataUrls.map((imageUrl, idx) => ({
                imageUrl,
                alt: name,
                order: idx,
              })),
            }
          : undefined,
    },
  });

  revalidatePartnerPages();
  return { success: true };
}

export async function updatePartnerAction(formData: FormData) {
  await ensureAdmin();

  const id = String(formData.get("id") || "").trim();
  const name = String(formData.get("name") || "").trim();
  if (!id || !name) {
    throw new Error("Dados inválidos para atualizar o parceiro.");
  }

  const existing = await prisma.partner.findUnique({
    where: { id },
    include: { images: { orderBy: { order: "asc" } } },
  });
  if (!existing) {
    throw new Error("Parceiro não encontrado.");
  }

  const category = String(formData.get("category") || "").trim() || null;
  const description = String(formData.get("description") || "").trim() || null;
  const rawInstagram = String(formData.get("instagram") || "").trim();
  const rawLink = String(formData.get("link") || "").trim();
  const ctaLabel = String(formData.get("ctaLabel") || "").trim() || null;
  const active = formData.get("active") !== "false";
  const parsedOrder = Number.parseInt(
    String(formData.get("order") ?? existing.order),
    10,
  );
  const order = Number.isFinite(parsedOrder) ? parsedOrder : existing.order;

  const instagram = rawInstagram ? normalizeInstagramUrl(rawInstagram) : null;
  const link = rawLink ? normalizeExternalUrl(rawLink) : null;

  const removeLogo = formData.get("removeLogo") === "true";
  const logoFile = formData.get("logoFile");
  const newImageFiles = formData
    .getAll("imageFiles")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  const validExistingIds = new Set(existing.images.map((img) => img.id));
  let keptImageIds: string[] = existing.images.map((img) => img.id);
  const keptRaw = formData.get("keptImageIds");
  if (typeof keptRaw === "string" && keptRaw.trim()) {
    try {
      const parsed = JSON.parse(keptRaw) as unknown[];
      if (Array.isArray(parsed)) {
        const seen = new Set<string>();
        keptImageIds = parsed.filter((item): item is string => {
          if (typeof item !== "string") return false;
          if (!validExistingIds.has(item) || seen.has(item)) return false;
          seen.add(item);
          return true;
        });
      }
    } catch {
      // keep existing order fallback
    }
  }

  const newGalleryUrls: string[] = [];
  for (const file of newImageFiles) {
    newGalleryUrls.push(await fileToDataUrl(file));
  }

  const hadDedicatedLogo =
    existing.images.length > 0 &&
    existing.logoUrl !== existing.images[0].imageUrl;

  let nextLogoUrl = existing.logoUrl;
  if (logoFile instanceof File && logoFile.size > 0) {
    nextLogoUrl = await fileToDataUrl(logoFile);
  } else if (removeLogo) {
    const firstKeptId = keptImageIds[0];
    const firstKept = existing.images.find((img) => img.id === firstKeptId);
    nextLogoUrl = firstKept?.imageUrl || newGalleryUrls[0] || "";
  } else if (!hadDedicatedLogo && existing.images.length > 0) {
    // Legacy partner whose logoUrl mirrored first gallery image
    const firstKeptId = keptImageIds[0];
    const firstKept = existing.images.find((img) => img.id === firstKeptId);
    nextLogoUrl = firstKept?.imageUrl || newGalleryUrls[0] || existing.logoUrl;
  }

  if (!nextLogoUrl) {
    throw new Error(
      "Mantenha ao menos uma imagem ou a logo cadastrada para o parceiro.",
    );
  }

  await prisma.$transaction(async (tx) => {
    // Delete removed images
    const idsToDelete = existing.images
      .filter((img) => !keptImageIds.includes(img.id))
      .map((img) => img.id);

    if (idsToDelete.length > 0) {
      await tx.partnerImage.deleteMany({
        where: { id: { in: idsToDelete }, partnerId: id },
      });
    }

    // Reorder kept images
    for (let idx = 0; idx < keptImageIds.length; idx++) {
      const imgId = keptImageIds[idx];
      await tx.partnerImage
        .updateMany({
          where: { id: imgId, partnerId: id },
          data: { order: idx, alt: name },
        })
        .catch(() => null);
    }

    // Append new images
    const baseOrder = keptImageIds.length;
    if (newGalleryUrls.length > 0) {
      await tx.partnerImage.createMany({
        data: newGalleryUrls.map((imageUrl, idx) => ({
          partnerId: id,
          imageUrl,
          alt: name,
          order: baseOrder + idx,
        })),
      });
    }

    await tx.partner.update({
      where: { id },
      data: {
        name,
        category,
        description,
        instagram,
        link,
        ctaLabel,
        logoUrl: nextLogoUrl,
        active,
        order,
      },
    });
  });

  revalidatePartnerPages();
  return { success: true };
}

export async function togglePartnerActive(id: string, active: boolean) {
  await ensureAdmin();
  await prisma.partner.update({
    where: { id },
    data: { active },
  });
  revalidatePartnerPages();
}

export async function reorderPartnersAction(orderedIds: string[]) {
  await ensureAdmin();
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.partner.update({
        where: { id },
        data: { order: index },
      }),
    ),
  );
  revalidatePartnerPages();
}

export async function deletePartner(id: string) {
  await ensureAdmin();
  await prisma.partner.delete({
    where: { id },
  });
  revalidatePartnerPages();
}
