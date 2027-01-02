import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

/** Runs a server action from the browser; a lost connection becomes a message instead of the full error page. */
export const guard = <S, A extends unknown[]>(action: (...args: A) => Promise<S>, failed: S) => async (...args: A): Promise<S> => {
  try { return await action(...args); } catch (e) {
    unstable_rethrow(e);
    // The app was updated while this page was open, so pressing again can never work. A fresh page can.
    if (unstable_isUnrecognizedActionError(e)) location.reload();
    return failed;
  }
};
