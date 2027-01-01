import { login } from "@/app/actions";
import { getT } from "@/lib/lang";
import { ActionForm } from "./ActionForm";
import { Field } from "./fields";

export async function SignIn({ username }: { username?: string }) {
  const t = await getT();
  return (
    <ActionForm action={login} submit={t.gate.signIn}>
      <Field label={t.gate.username}><input name="username" autoComplete="username" autoCapitalize="none" defaultValue={username} required /></Field>
      <Field label={t.gate.password}><input name="password" type="password" autoComplete="current-password" required /></Field>
    </ActionForm>
  );
}
