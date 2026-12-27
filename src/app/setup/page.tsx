import { connection } from "next/server";
import { notFound } from "next/navigation";
import { setup } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Gate } from "@/components/Gate";
import { Field, Passwords } from "@/components/fields";
import { getT } from "@/lib/lang";

export default async function Setup() {
  await connection();
  if ((process.env.SETUP_TOKEN ?? "").length < 24) notFound();
  const t = await getT();
  return (
    <Gate title={t.gate.setupTitle} lead={t.gate.setupLead}>
      <ActionForm action={setup} submit={t.gate.makeAdmin}>
        <Field label={t.gate.setupToken}><input name="token" type="password" autoComplete="off" required /></Field>
        <Field label={t.gate.name}><input name="name" maxLength={60} required /></Field>
        <Field label={t.gate.username} hint={t.gate.usernameHint}><input name="username" autoCapitalize="none" autoComplete="username" required /></Field>
        <Passwords />
      </ActionForm>
    </Gate>
  );
}
