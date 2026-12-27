import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, asLang, dict } from "./i18n";

export const getLang = async () => asLang((await cookies()).get(LANG_COOKIE)?.value);
export const getT = async () => dict(await getLang());
