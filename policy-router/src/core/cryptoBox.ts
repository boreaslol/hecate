import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface EncryptedBox {
  alg: "aes-256-gcm";
  kid: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function keyId(secret: string): string {
  return createHash("sha256").update(secret).digest("hex").slice(0, 12);
}

export function encryptJson(value: unknown, secret: string): EncryptedBox {
  const key = normalizeKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(value ?? null), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: "aes-256-gcm",
    kid: keyId(secret),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: ciphertext.toString("base64")
  };
}

export function decryptJson(box: unknown, secret: string): unknown {
  if (!isEncryptedBox(box)) return null;
  const key = normalizeKey(secret);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
  decipher.setAuthTag(Buffer.from(box.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(box.ciphertext, "base64")),
    decipher.final()
  ]).toString("utf8");
  return JSON.parse(plaintext) as unknown;
}

function normalizeKey(secret: string): Buffer {
  if (/^[a-f0-9]{64}$/i.test(secret)) {
    return Buffer.from(secret, "hex");
  }
  const base64 = Buffer.from(secret, "base64");
  if (base64.length === 32) {
    return base64;
  }
  return createHash("sha256").update(secret).digest();
}

function isEncryptedBox(value: unknown): value is EncryptedBox {
  if (!value || typeof value !== "object") return false;
  const box = value as Record<string, unknown>;
  return (
    box.alg === "aes-256-gcm" &&
    typeof box.iv === "string" &&
    typeof box.tag === "string" &&
    typeof box.ciphertext === "string"
  );
}
