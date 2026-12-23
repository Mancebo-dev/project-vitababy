export interface PartnerImageDTO {
  id: string;
  imageUrl: string;
  alt: string | null;
  order: number;
}

export interface PartnerWithImagesDTO {
  id: string;
  name: string;
  logoUrl: string;
  link: string | null;
  instagram: string | null;
  category: string | null;
  description: string | null;
  ctaLabel: string | null;
  active: boolean;
  order: number;
  images: PartnerImageDTO[];
}

/**
 * Normalizes an Instagram handle ("@clinica", "clinica") or URL into a safe HTTPS URL.
 */
export function normalizeInstagramUrl(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  // Reject any non-http(s) URI scheme such as javascript:, data:, ftp:, etc.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return null;
  }

  if (/instagram\.com\//i.test(trimmed)) {
    try {
      const url = new URL(`https://${trimmed.replace(/^\/+/, "")}`);
      const host = url.hostname.toLowerCase();
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        (host === "instagram.com" || host.endsWith(".instagram.com"))
      ) {
        return url.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  // Reject arbitrary URLs/paths that are not plain handles
  if (trimmed.includes("/")) {
    return null;
  }

  const handle = trimmed.replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
  if (!handle) return null;
  return `https://www.instagram.com/${handle}/`;
}

/**
 * Formats an Instagram URL or handle into "@handle" for clean UI display.
 */
export function formatInstagramHandle(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
  if (
    urlMatch &&
    !["p", "reel", "stories", "explore"].includes(urlMatch[1].toLowerCase())
  ) {
    return `@${urlMatch[1]}`;
  }

  if (!/^https?:\/\//i.test(trimmed) && !trimmed.includes("/")) {
    const clean = trimmed.replace(/^@+/, "").replace(/[^a-zA-Z0-9._]/g, "");
    return clean ? `@${clean}` : null;
  }

  return "Instagram";
}

/**
 * Validates and normalizes an external link URL (blocks unsafe protocols like javascript:).
 */
export function normalizeExternalUrl(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Block non-http(s) URI schemes (javascript:, data:, ftp:, etc.) while allowing host:port
  if (
    /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)/.test(trimmed) &&
    !/^https?:\/\//i.test(trimmed)
  ) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(candidate);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns the ordered gallery images for a partner, falling back to legacy logoUrl
 * when no PartnerImage records exist yet.
 */
export function getPartnerGalleryImages(
  partner: Pick<PartnerWithImagesDTO, "name" | "logoUrl" | "images">,
): PartnerImageDTO[] {
  if (partner.images && partner.images.length > 0) {
    return [...partner.images].sort((a, b) => a.order - b.order);
  }
  if (partner.logoUrl) {
    return [
      {
        id: "legacy-cover",
        imageUrl: partner.logoUrl,
        alt: partner.name,
        order: 0,
      },
    ];
  }
  return [];
}

/**
 * Returns true when the partner has a dedicated logo distinct from the first gallery image.
 */
export function hasDedicatedPartnerLogo(
  partner: Pick<PartnerWithImagesDTO, "logoUrl" | "images">,
): boolean {
  if (!partner.logoUrl) return false;
  if (!partner.images || partner.images.length === 0) return false;
  const firstImage = [...partner.images].sort((a, b) => a.order - b.order)[0];
  return partner.logoUrl !== firstImage.imageUrl;
}
