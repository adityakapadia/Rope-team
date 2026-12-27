import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query } from "./db";
import { hashToken, newToken } from "./secrets";

const COOKIE = "rope_session";
const SESSION_DAYS = 390; // covers the whole year; browsers cap cookies near 400 days

export type Member = {
  id: number; name: string; username: string; role: "member" | "admin";
  sandhya_required: boolean; target_sleep: number; target_wake: number; tz: string; joined_on: string;
};

export async function startSession(memberId: number) {
  const token = newToken();
  await query("DELETE FROM sessions WHERE expires_at < now()");
  await query("INSERT INTO sessions(token_hash, member_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))",
    [hashToken(token), memberId, SESSION_DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  jar.delete(COOKIE);
}

export const currentMember = cache(async (): Promise<Member | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [m] = await query<Member>(
    `SELECT m.id, m.name, m.username, m.role, m.sandhya_required, m.target_sleep, m.target_wake, m.tz, m.joined_on::text
     FROM sessions s JOIN members m ON m.id = s.member_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND m.active`, [hashToken(token)]);
  return m ?? null;
});

export async function requireMember(): Promise<Member> {
  return (await currentMember()) ?? redirect("/login");
}

export async function requireAdmin(): Promise<Member> {
  const m = await requireMember();
  return m.role === "admin" ? m : redirect("/");
}
