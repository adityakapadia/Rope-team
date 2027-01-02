"use client";
import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { addMember, memberAction, renameMember, type FormState, type LinkState } from "@/app/actions";
import { useT } from "@/components/Lang";
import { guard } from "@/lib/guard";
import { Field, ZoneSelect } from "@/components/fields";
import { INDIA } from "@/lib/time";
import type { AdminRow } from "@/lib/store";

function Result({ state }: { state: LinkState }) {
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  if (state?.error) return <em role="alert">{state.error}</em>;
  if (!state?.link) return null;
  const link = state.link;
  const message = t.admin.linkMessage(state.name ?? "", link);
  return (
    <div className="invite" role="status">
      <p>{t.admin.linkNote(state.name ?? "")}</p>
      <input readOnly value={link} aria-label={t.admin.privateLink} onFocus={(e) => e.target.select()} />
      <div className="row">
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">{t.admin.whatsapp}</a>
        <button type="button" className="btn quiet" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(link), () => {})}>{copied === link ? t.admin.copied : t.admin.copy}</button>
      </div>
    </div>
  );
}

export function AddMember() {
  const t = useT();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [sandhya, setSandhya] = useState("required");
  const [zone, setZone] = useState<string>(INDIA);
  const [state, action, busy] = useActionState<LinkState, FormData>(async (s, f) => {
    const next = await guard(addMember, { error: t.errors.offline })(s, f);
    if (next?.link) { setName(""); setUsername(""); setSandhya("required"); setZone(INDIA); }
    return next;
  }, null);
  return (
    <form action={action} className="card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => action(f)); }}>
      <h2>{t.admin.newMember}</h2>
      <Field label={t.gate.name}><input name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required /></Field>
      <Field label={t.gate.username} hint={t.admin.usernameHint}><input name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="off" required /></Field>
      <fieldset>
        <legend>{t.board.sandhya}</legend>
        <div className="chips">
          {[["required", t.admin.required], ["optional", t.admin.optional]].map(([v, l]) => (
            <label key={v}><input type="radio" name="sandhya" value={v} checked={sandhya === v} onChange={() => setSandhya(v!)} /><span>{l}</span></label>
          ))}
        </div>
      </fieldset>
      <Field label={t.admin.zone}><ZoneSelect value={zone} onChange={setZone} /></Field>
      <button className="btn wide" disabled={busy}>{t.admin.add}</button>
      <Result state={state} />
    </form>
  );
}

export function MemberRow({ m }: { m: AdminRow }) {
  const t = useT();
  const [state, action, busy] = useActionState<LinkState, FormData>(guard(memberAction, { error: t.errors.offline }), null);
  const [zone, setZone] = useState(m.tz);
  const [name, setName] = useState(m.name);
  const [renamed, rename, renaming] = useActionState<FormState, FormData>(guard(renameMember, { error: t.errors.offline }), null);
  const renameForm = `rename-${m.id}`;
  const act = (what: string, label: string) => <button name="do" value={what} disabled={busy} className="btn quiet">{label}</button>;
  return (
    <li className={m.active ? undefined : "off"}>
      <p><strong>{m.name}</strong> <small>{m.username}</small></p>
      <p className="tags">
        {m.role === "admin" && <span>{t.nav.admin}</span>}
        <span>{t.admin.sandhya(m.sandhya_required)}</span>
        {m.tz !== INDIA && <span>{t.zones[m.tz]}</span>}
        {!m.active ? <span>{t.admin.off}</span> : !m.joined && <span className="wait">{t.admin.notJoined}</span>}
      </p>
      {/* Submitted by hand: React's own submit resets the form, which showed India again after a new place was saved. */}
      <form action={action} onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const pressed = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
        f.set(pressed.name, pressed.value);
        startTransition(() => action(f));
      }}>
        <input type="hidden" name="id" value={m.id} />
        <input type="hidden" name="name" value={m.name} />
        {/* A sent link cannot be shown again (only its hash is stored), so a new one is one press away until they join. */}
        {m.active && !m.joined && act("link", t.admin.newLink)}
        {m.active && m.joined && <Link className="btn quiet" href={`/admin/entry?member=${m.id}`}>{t.fill.open}</Link>}
        <details>
          <summary>{t.admin.change}</summary>
          <div className="row">
            {m.active && m.joined && act("link", t.admin.resetLink)}
            {m.sandhya_required ? act("sandhya-off", t.admin.makeOptional) : act("sandhya-on", t.admin.makeRequired)}
            {m.role === "admin" ? act("admin-off", t.admin.dropAdmin) : act("admin-on", t.admin.makeAdmin)}
            {m.active ? act("deactivate", t.admin.deactivate) : act("activate", t.admin.activate)}
          </div>
          <div className="two zone">
            <input form={renameForm} name="name" aria-label={t.admin.nameOf(m.name)} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" required />
            <button form={renameForm} className="btn quiet" disabled={renaming || name.trim() === m.name}>{t.admin.rename}</button>
          </div>
          {renamed?.error && <em role="alert">{renamed.error}</em>}
          {renamed?.done && <p className="note" role="status">{renamed.done}</p>}
          <div className="two zone"><ZoneSelect value={zone} onChange={setZone} />{act("zone", t.admin.setZone)}</div>
        </details>
        <Result state={state} />
      </form>
      {/* A form of its own, so that Enter in the name box renames and never presses the first button above. */}
      <form id={renameForm} action={rename} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => rename(f)); }}>
        <input type="hidden" name="id" value={m.id} />
      </form>
    </li>
  );
}
