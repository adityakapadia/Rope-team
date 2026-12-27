import type { ReactNode } from "react";
import type { Member } from "@/lib/auth";
import { nowIn } from "@/lib/time";
import { Fresh } from "./Fresh";
import { Nav } from "./Nav";

/** `bare` leaves out the menu: while the morning is being asked, there is one thing to do. */
export function Shell({ me, bare, children }: { me: Member; bare?: boolean; children: ReactNode }) {
  const { minutes } = nowIn(me.tz);
  return <><Fresh minutes={minutes} renderedAt={Date.now()} /><main>{children}</main>{!bare && <Nav me={me.id} admin={me.role === "admin"} />}</>;
}
