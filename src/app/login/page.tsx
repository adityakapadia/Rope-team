import { redirect } from "next/navigation";
import { Gate } from "@/components/Gate";
import { SignIn } from "@/components/SignIn";
import { currentMember } from "@/lib/auth";
import { getT } from "@/lib/lang";

export default async function Login() {
  if (await currentMember()) redirect("/");
  const t = await getT();
  return (
    <Gate title={t.app} lead={t.tagline}>
      <SignIn />
      <p className="note">{t.gate.forgot}</p>
    </Gate>
  );
}
