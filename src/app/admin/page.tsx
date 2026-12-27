import { deleteTrial } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Shell } from "@/components/Shell";
import { requireAdmin } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { SEASON_START } from "@/lib/season";
import { allMembers, countBefore } from "@/lib/store";
import { nowIn } from "@/lib/time";
import { AddMember, MemberRow } from "./forms";

export default async function Admin() {
  const me = await requireAdmin();
  const t = await getT();
  const started = nowIn(me.tz).today >= SEASON_START;
  const [members, trial] = await Promise.all([allMembers(), started ? countBefore(SEASON_START) : 0]);
  return (
    <Shell me={me}>
      <h1 className="title">{t.nav.admin}</h1>
      <AddMember />
      <h2 className="sub">{t.admin.members(members.filter((m) => m.active).length)}</h2>
      <ul className="people">{members.map((m) => <MemberRow key={m.id} m={m} />)}</ul>
      <h2 className="sub">{t.admin.data}</h2>
      <p><a className="btn quiet" href="/admin/export" download>{t.admin.csv}</a></p>
      <p className="note">{t.admin.backup}</p>
      {!started && <p className="note">{t.admin.trialNote}</p>}
      {trial > 0 && (
        <ActionForm action={deleteTrial} submit={t.admin.deleteTrial(trial)}>
          <label className="check"><input type="checkbox" name="sure" required /> {t.admin.deleteSure}</label>
        </ActionForm>
      )}
    </Shell>
  );
}
