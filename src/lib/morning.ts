import "server-only";
import { redirect } from "next/navigation";
import { requireMember, type Member } from "./auth";
import { ASK_FROM } from "./rules";
import { editableDays } from "./season";
import { entriesOf, isExam } from "./store";
import { nowIn } from "./time";

/** Once the night is over, a member's own entry comes before everything else. Not on an exam day. */
export async function mustFill(me: Member): Promise<boolean> {
  const { today, minutes } = nowIn(me.tz);
  return minutes >= ASK_FROM && editableDays(today).includes(today) && !(await entriesOf(me.id, today, today)).length && !(await isExam(me.id, today));
}

/** For the pages that show the team's or a member's numbers. */
export async function requireFilled(): Promise<Member> {
  const me = await requireMember();
  return (await mustFill(me)) ? redirect("/") : me;
}
