import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 32768, R = 8, P = 1;
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, fail) =>
    scrypt(password.normalize("NFKC"), salt, 32, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? fail(e) : ok(k))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}

/** Does the same work when there is no hash, so timing does not reveal which usernames exist. */
export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  const [salt, key] = (stored ?? "").split(":");
  const got = await derive(password, Buffer.from(salt || "none", "base64"));
  const want = Buffer.from(key ?? "", "base64");
  return want.length === got.length && timingSafeEqual(want, got);
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const sameSecret = (a: string, b: string) => timingSafeEqual(Buffer.from(hashToken(a)), Buffer.from(hashToken(b)));
