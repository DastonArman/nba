/** A made-up authenticator: it answers as a phone with Face ID does, or lies in a chosen way. For the sign-in tests. */
import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
const S = "https://dastonarman.com";
export const sha = (b: string | Buffer) => createHash("sha256").update(b).digest(), b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url"), num = (v: number, size: number) => { const b = Buffer.alloc(size); b.writeUIntBE(v, 0, size); return b; };
export interface Key { id: Buffer; pub: Buffer; priv: KeyObject; user: string; count: number }
export interface Lie { rp?: string; origin?: string; type?: string; challenge?: string; flags?: number; extra?: object; idIn?: Buffer }
const auth = (k: Key, l: Lie, flags: number, tail = Buffer.alloc(0)) => Buffer.concat([sha(l.rp ?? "dastonarman.com"), num(l.flags ?? flags, 1), num(k.count, 4), tail]);
const client = (type: string, challenge: string, l: Lie) => Buffer.from(JSON.stringify({ type: l.type ?? type, challenge: l.challenge ?? challenge, origin: l.origin ?? S, crossOrigin: false, ...l.extra }));
export const newKey = (user = "", curve = "P-256"): Key => { const p = generateKeyPairSync("ec", { namedCurve: curve }); return { id: randomBytes(20), pub: p.publicKey.export({ type: "spki", format: "der" }), priv: p.privateKey, user, count: 0 }; };
export const made = (k: Key, challenge: string, l: Lie = {}) => ({ id: b64(k.id), key: b64(k.pub), client: b64(client("webauthn.create", challenge, l)), auth: b64(auth(k, l, 0x5d, Buffer.concat([Buffer.alloc(16), num(k.id.length, 2), l.idIn ?? k.id, Buffer.from("a0", "hex")]))) });
export const signed = (k: Key, challenge: string, l: Lie = {}) => { const a = auth(k, l, 0x1d), c = client("webauthn.get", challenge, l); return { id: b64(k.id), client: b64(c), auth: b64(a), sig: b64(createSign("SHA256").update(Buffer.concat([a, sha(c)])).sign(k.priv)), user: k.user }; };
