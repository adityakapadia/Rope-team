import { deleteTrial } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Shell } from "@/components/Shell";
import { requireAdmin } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { SEASON_START } from "@/lib/season";
import { allMembers, countBefore } from "@/lib/store";
import { AddMember, MemberRow } from "./forms";

export default async function Admin() {
  const me = await requireAdmin();
  const t = await getT();
  // Entries from before the year are not shown anywhere; this is where they can be removed for good.
  const [members, trial] = await Promise.all([allMembers(), countBefore(SEASON_START)]);
  return (
    <Shell me={me}>
      <h1 className="title">{t.nav.admin}</h1>
      <AddMember />
      <h2 className="sub">{t.admin.members(members.filter((m) => m.active).length)}</h2>
      <ul className="people">{members.map((m) => <MemberRow key={m.id} m={m} />)}</ul>
      <h2 className="sub">{t.admin.data}</h2>
      <p><a className="btn quiet" href="/admin/export" download>{t.admin.csv}</a></p>
      <p className="note">{t.admin.backup}</p>
      {trial > 0 && <p className="note">{t.admin.trialNote(SEASON_START)}</p>}
      {trial > 0 && (
        <ActionForm action={deleteTrial} submit={t.admin.deleteTrial(trial)}>
          <label className="check"><input type="checkbox" name="sure" required /> {t.admin.deleteSure}</label>
        </ActionForm>
      )}
    </Shell>
  );
}
