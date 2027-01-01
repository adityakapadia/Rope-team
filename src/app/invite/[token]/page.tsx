import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptInvite } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Gate } from "@/components/Gate";
import { SignIn } from "@/components/SignIn";
import { Passwords, TargetFields } from "@/components/fields";
import { currentMember } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { readInvite, spentInvite } from "@/lib/store";

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  const m = await readInvite(token);
  if (!m) {
    // Members keep their link and open the app with it again, so a used link has to lead back in.
    const [me, owner] = await Promise.all([currentMember(), spentInvite(token)]);
    if (me && (!owner || owner.id === me.id)) redirect("/");
    if (owner) return (
      <Gate title={t.gate.hello(owner.name)} lead={t.gate.ready}>
        <p className="note">{t.gate.readyHint} {t.gate.yourUsername}: <b>{owner.username}</b></p>
        <SignIn username={owner.username} />
        <p className="note">{t.gate.forgot}</p>
      </Gate>
    );
    return (
      <Gate title={t.gate.badLink} lead={t.gate.badLinkLead}>
        <p className="note">{t.gate.askLink}</p>
        <Link className="btn wide" href="/login">{t.gate.signIn}</Link>
      </Gate>
    );
  }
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
