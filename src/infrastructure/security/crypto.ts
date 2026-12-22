import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const OAUTH_STATE_TTL_MS = 15 * 60 * 1000; // 15 minutos

function getMasterKey(): Buffer {
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "vitababy-local-dev-secret-change-in-production";
  return crypto.createHash("sha256").update(secret).digest();
}

/**
 * Encrypts sensitive strings (OAuth access/refresh tokens) using AES-256-GCM.
 * Format: iv(hex):authTag(hex):cipherText(hex)
 */
export function encryptSecret(plainText: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts AES-256-GCM encrypted strings produced by encryptSecret.
 */
export function decryptSecret(cipherText: string): string {
  const parts = cipherText.split(":");
  if (parts.length !== 3) {
    throw new Error("Formato de segredo criptografado inválido.");
  }
  const [ivHex, authTagHex, encryptedHex] = parts;
  const key = getMasterKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export interface OAuthStatePayload {
  userId: string;
  nonce: string;
  ts: number;
}

/**
 * Signs an OAuth state payload with HMAC-SHA256 to protect against CSRF.
 */
export function signOAuthState(payload: OAuthStatePayload): string {
  const key = getMasterKey();
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = crypto
    .createHmac("sha256", key)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

/**
 * Verifies signature and expiration (15m) of an OAuth state token.
 */
export function verifyOAuthState(state: string): OAuthStatePayload | null {
  try {
    const parts = state.split(".");
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;

    const key = getMasterKey();
    const expected = crypto
      .createHmac("sha256", key)
      .update(encoded)
      .digest("base64url");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as OAuthStatePayload;

    if (!payload?.userId || !payload?.nonce || typeof payload.ts !== "number") {
      return null;
    }
    if (Date.now() - payload.ts > OAUTH_STATE_TTL_MS) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function generateRandomToken(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}
