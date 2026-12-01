// Khan's GraphQL client, written against a tiny transport so the same code runs in
// the Electron main process and inside the Android WebView. No node or electron imports here.
import type { OperationName } from "../operations";
import type { GqlResponse, LoginResult } from "../ipc";
import operations from "./operations.json";

export const KHAN_ORIGIN = "https://www.khanacademy.org";

export type HttpResponse = { status: number; text: string };

/** The only platform-specific part: Electron implements it with its session, Android with a Java bridge. */
export interface KhanTransport {
  post(url: string, headers: Record<string, string>, body: string): Promise<HttpResponse>;
  getCookie(name: string): Promise<string | null>;
  setCookie(name: string, value: string, maxAgeSeconds: number): Promise<void>;
}

export interface KhanClient {
  gql<T = unknown>(name: OperationName, variables?: Record<string, unknown>): Promise<GqlResponse<T>>;
  loginWithPassword(input: { identifier: string; password: string; twoFactorCode?: string }): Promise<LoginResult>;
  isSignedIn(): Promise<boolean>;
}

type StoredOperation = { type: string; hash: string; query: string };
const OPS = operations as Record<OperationName, StoredOperation>;

function randomHex(bytes: number): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function createKhanClient(t: KhanTransport): KhanClient {
  /**
   * Khan's CSRF guard: every mutation must echo the `fkey` cookie in the
   * `x-ka-fkey` header. Khan's own JS mints the cookie client-side, so we do too.
   */
  async function ensureFkey(): Promise<string> {
    const existing = await t.getCookie("fkey");
    if (existing) return existing;
    const value = `1.0_${randomHex(16)}_${Math.floor(Date.now() / 1000)}`;
    await t.setCookie("fkey", value, 60 * 60 * 24 * 365);
    return value;
  }

  /**
   * Sends one safelisted operation to Khan through the platform's cookie session.
   * The query text and hash come from operations.json, so the server accepts it
   * exactly as it would from khanacademy.org.
   */
  async function gql<T = unknown>(
    name: OperationName,
    variables: Record<string, unknown> = {},
  ): Promise<GqlResponse<T>> {
    const op = OPS[name];
    const fkey = await ensureFkey();
    const url = `${KHAN_ORIGIN}/api/internal/graphql/${name}?hash=${op.hash}&lang=en&app=khanacademy`;
    const res = await t.post(
      url,
      {
        "content-type": "application/json",
        "x-ka-fkey": fkey,
        referer: `${KHAN_ORIGIN}/`,
      },
      JSON.stringify({ operationName: name, query: op.query, variables }),
    );
    try {
      return JSON.parse(res.text) as GqlResponse<T>;
    } catch {
      const hint = res.text.includes("safelist")
        ? " — Khan changed this query; run `bun run harvest` to refresh src/shared/khan/operations.json"
        : "";
      return { errors: [{ message: `HTTP ${res.status} from ${name}: ${res.text.slice(0, 200)}${hint}` }] };
    }
  }

  type LoginPayload = {
    loginWithPassword: { user: { kaid: string } | null; error: { code: string } | null } | null;
  };

  async function loginWithPassword(input: {
    identifier: string;
    password: string;
    twoFactorCode?: string;
  }): Promise<LoginResult> {
    const res = input.twoFactorCode
      ? await gql<LoginPayload>("loginWithPasswordAndTwoFactorCodeMutation", {
          identifier: input.identifier,
          password: input.password,
          twoFactorAuthCode: input.twoFactorCode,
          rememberTwoFactor: true,
        })
      : await gql<LoginPayload>("loginWithPasswordMutation", {
          identifier: input.identifier,
          password: input.password,
        });

    const payload = res.data?.loginWithPassword;
    if (payload?.user && !payload.error) return { ok: true };
    const code = payload?.error?.code ?? res.errors?.[0]?.message ?? "UNKNOWN";
    return { ok: false, code, needsTwoFactor: code === "TWO_FACTOR_CODE_REQUIRED" };
  }

  type ProfilePayload = { user: { kaid: string; isPhantom: boolean } | null };

  /** True only for a real (non-guest) account. */
  async function isSignedIn(): Promise<boolean> {
    const res = await gql<ProfilePayload>("getFullUserProfile");
    const user = res.data?.user;
    return Boolean(user && !user.isPhantom);
  }

  return { gql, loginWithPassword, isSignedIn };
}
