const encoder = new TextEncoder();

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Constant-time comparison so response timing doesn't leak how much of a signature matched.
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const SIGNATURE_TOLERANCE_SECONDS = 300;

// The signed string is `${timestamp}.${method}.${path}.${body}`. Binding the method and path stops a
// valid signature for one endpoint from being replayed against another.
export function signingString(timestamp: string, method: string, path: string, body: string): string {
  return `${timestamp}.${method.toUpperCase()}.${path}.${body}`;
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export async function verifySignedRequest(args: {
  secret: string | undefined;
  timestamp: string | null;
  signature: string | null;
  method: string;
  path: string;
  body: string;
  nowSeconds?: number;
}): Promise<VerifyResult> {
  const { secret, timestamp, signature, method, path, body } = args;
  if (!secret) return { ok: false, reason: "Server is missing the shared secret." };
  if (!timestamp || !signature) return { ok: false, reason: "Missing signature headers." };

  const ts = Number(timestamp);
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > SIGNATURE_TOLERANCE_SECONDS) {
    return { ok: false, reason: "Timestamp is outside the allowed window." };
  }

  const expected = await hmacHex(secret, signingString(timestamp, method, path, body));
  const provided = signature.startsWith("sha256=") ? signature.slice(7) : signature;
  if (!timingSafeEqual(expected, provided.toLowerCase())) {
    return { ok: false, reason: "Invalid signature." };
  }
  return { ok: true };
}
