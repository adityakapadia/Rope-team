import { acceptInvite } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Gate } from "@/components/Gate";
import { Passwords, TargetFields } from "@/components/fields";
import { getT } from "@/lib/lang";
import { readInvite } from "@/lib/store";

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  const m = await readInvite(token);
  if (!m) return <Gate title={t.gate.badLink} lead={t.gate.badLinkLead}><p className="note">{t.gate.askLink}</p></Gate>;
  return (
    <Gate title={t.gate.hello(m.name)} lead={m.joined ? t.gate.choosePassword : t.gate.welcome}>
      <ActionForm action={acceptInvite} submit={m.joined ? t.gate.change : t.gate.join}>
        <input type="hidden" name="token" value={token} />
        <p className="note">{t.gate.yourUsername}: <b>{m.username}</b></p>
        <input type="hidden" name="username" autoComplete="username" value={m.username} readOnly />
        <Passwords />
        {!m.joined && <TargetFields sleep={m.target_sleep} wake={m.target_wake} />}
      </ActionForm>
    </Gate>
  );
}
