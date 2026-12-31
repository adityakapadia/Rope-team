import Link from "next/link";
import { logout, saveTargets, saveZone } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Shell } from "@/components/Shell";
import { MyZone, TargetFields } from "@/components/fields";
import { LangSwitch } from "@/components/Lang";
import { requireMember } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { nowIn } from "@/lib/time";

export default async function Profile() {
  const me = await requireMember();
  const t = await getT();
  const now = nowIn(me.tz);
  return (
    <Shell me={me}>
      <h1 className="title">{me.name}</h1>
      <ActionForm action={saveTargets} submit={t.targets.save}>
        <TargetFields sleep={me.target_sleep} wake={me.target_wake} />
      </ActionForm>
      <p className="note">{t.profile.sandhya(me.sandhya_required)}</p>
      <Link className="btn quiet wide" href="/exam">{t.exam.open}</Link>
      <ActionForm action={saveZone} submit={t.profile.zoneSave}><MyZone tz={me.tz} /></ActionForm>
      <p className="note">{t.ask.clock(t.zones[me.tz]!, now.minutes)} {t.weekday(now.today)}, {t.day(now.today)}</p>
      <h2 className="sub">{t.language}</h2>
      <LangSwitch />
      <h2 className="sub">{t.profile.installTitle}</h2>
      <p className="note">{t.profile.install}</p>
      <form action={logout}><button className="link">{t.profile.signOut}</button></form>
    </Shell>
  );
}
