
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

type DerivSessionPayload = {
  userId: string;
  accessToken: string;
};

function getEncryptionKey(): Buffer {
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;

  if (!encryptionKey) {
    throw new Error("Deriv encryption configuration is missing.");
  }

  const key = Buffer.from(encryptionKey, "base64");

  if (key.length !== 32) {
    throw new Error("Invalid Deriv encryption configuration.");
  }

  return key;
}

export function encryptDerivSession(
  accessToken: string,
  userId: string
): string {
  if (!accessToken || !userId) {
    throw new Error("Invalid Deriv session details.");
  }

  const key = getEncryptionKey();
  const iv = randomBytes(12);

  const cipher = createCipheriv("aes-256-gcm", key, iv);

  const payload: DerivSessionPayload = {
    userId,
    accessToken,
  };

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptDerivSession(
  encryptedSession: string,
  expectedUserId: string
): string {
  if (!encryptedSession || !expectedUserId) {
    throw new Error("Invalid Deriv session.");
  }

  const key = getEncryptionKey();

  const [ivEncoded, tagEncoded, encryptedEncoded] =
    encryptedSession.split(".");

  if (!ivEncoded || !tagEncoded || !encryptedEncoded) {
    throw new Error("Invalid Deriv session format.");
  }

  const iv = Buffer.from(ivEncoded, "base64url");
  const tag = Buffer.from(tagEncoded, "base64url");
  const encrypted = Buffer.from(encryptedEncoded, "base64url");

  if (iv.length !== 12 || tag.length !== 16 || encrypted.length === 0) {
    throw new Error("Invalid Deriv session data.");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, iv);

  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");

  const payload = JSON.parse(decrypted) as Partial<DerivSessionPayload>;

  if (
    typeof payload.userId !== "string" ||
    typeof payload.accessToken !== "string" ||
    payload.userId !== expectedUserId ||
    !payload.accessToken
  ) {
    throw new Error("This Deriv session does not belong to this account.");
  }

  return payload.accessToken;
}
