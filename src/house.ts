/**
 * Whose things are whose. "home" is Daston and Deanna together, by name from a fixed list (`USERS` in src/auth.ts); everyone else is on their own.
 * Anything not on the list counts as a visitor, so a new kind of id can never reach the two of them's questions, marks or budget by accident.
 */
import { USERS, userById } from "./auth";

export const isHome = (uid: string) => userById(uid) !== null;
export const isVisitor = (uid: string) => !isHome(uid);
/** Who a question or a mark belongs to: the two people of the house together, or one person alone. An id that is itself the word "home" doesn't get in with it. */
export const ownerOf = (uid: string) => (isHome(uid) ? "home" : uid === "home" ? "not:home" : uid);
/** The same rule for a query: `${homeSql("user_id")}` is true for the two of them. The names come from code, never from a request. */
export const homeSql = (column: string) => `${column} IN (${USERS.map((u) => `'${u.id}'`).join(",")})`;
