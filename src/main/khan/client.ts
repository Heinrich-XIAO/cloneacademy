import { randomBytes } from "node:crypto";
import type { Session } from "electron";
import type { OperationName } from "../../shared/operations";
import type { GqlResponse } from "../../shared/ipc";
import operations from "./operations.json";

export const KHAN_ORIGIN = "https://www.khanacademy.org";

type StoredOperation = { type: string; hash: string; query: string };
const OPS = operations as Record<OperationName, StoredOperation>;

/**
 * Khan's CSRF guard: every mutation must echo the `fkey` cookie in the
 * `x-ka-fkey` header. Khan's own JS mints the cookie client-side, so we do too.
 */
async function ensureFkey(ses: Session): Promise<string> {
  const [existing] = await ses.cookies.get({ url: KHAN_ORIGIN, name: "fkey" });
  if (existing) return existing.value;
  const value = `1.0_${randomBytes(16).toString("hex")}_${Math.floor(Date.now() / 1000)}`;
  await ses.cookies.set({
    url: KHAN_ORIGIN,
    domain: ".khanacademy.org",
    name: "fkey",
    value,
    secure: true,
    expirationDate: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
  });
  return value;
}

/**
 * Sends one safelisted operation to Khan through the app's cookie session.
 * The query text and hash come from operations.json, so the server accepts it
 * exactly as it would from khanacademy.org.
 */
export async function gql<T = unknown>(
  ses: Session,
  name: OperationName,
  variables: Record<string, unknown> = {},
): Promise<GqlResponse<T>> {
  const op = OPS[name];
  const fkey = await ensureFkey(ses);
  const url = `${KHAN_ORIGIN}/api/internal/graphql/${name}?hash=${op.hash}&lang=en&app=khanacademy`;
  const res = await ses.fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      "x-ka-fkey": fkey,
      referer: `${KHAN_ORIGIN}/`,
    },
    body: JSON.stringify({ operationName: name, query: op.query, variables }),
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as GqlResponse<T>;
  } catch {
    const hint = text.includes("safelist")
      ? " — Khan changed this query; run `bun run harvest` to refresh src/main/khan/operations.json"
      : "";
    return { errors: [{ message: `HTTP ${res.status} from ${name}: ${text.slice(0, 200)}${hint}` }] };
  }
}
