import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Gate } from "@/components/Gate";
import { Field } from "@/components/fields";
import { currentMember } from "@/lib/auth";
import { getT } from "@/lib/lang";

export default async function Login() {
  if (await currentMember()) redirect("/");
  const t = await getT();
  return (
    <Gate title={t.app} lead={t.tagline}>
      <ActionForm action={login} submit={t.gate.signIn}>
        <Field label={t.gate.username}><input name="username" autoComplete="username" autoCapitalize="none" required /></Field>
        <Field label={t.gate.password}><input name="password" type="password" autoComplete="current-password" required /></Field>
      </ActionForm>
      <p className="note">{t.gate.forgot}</p>
    </Gate>
  );
}
