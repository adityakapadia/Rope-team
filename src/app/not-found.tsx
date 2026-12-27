import Link from "next/link";
import { getT } from "@/lib/lang";

export default async function NotFound() {
  const t = await getT();
  return <main><h1 className="title">{t.page.missing}</h1><p><Link className="btn" href="/">{t.page.back}</Link></p></main>;
}
