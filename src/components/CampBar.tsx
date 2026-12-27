"use client";
import { CAMP_EACH, CAMP_GROUP, type Camp } from "@/lib/insights";
import { useT } from "./Lang";

export function CampBar({ camp }: { camp: Camp }) {
  const t = useT();
  const share = Math.floor(camp.group);
  return (
    <>
      <div className="bar-track" role="img" aria-label={t.camp.bar(share, CAMP_GROUP)}>
        <span style={{ width: `${camp.group}%` }} /><i style={{ left: `${CAMP_GROUP}%` }} />
      </div>
      <small>{t.camp.detail(share, CAMP_GROUP, CAMP_EACH, camp.everyone)}</small>
    </>
  );
}
