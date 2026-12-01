import type { Session } from "electron";
import { KHAN_ORIGIN, type KhanTransport } from "../../shared/khan/client";

export { KHAN_ORIGIN };

/** Runs Khan requests and cookie reads/writes through an Electron session (cookie jar + Chromium network stack). */
export function sessionTransport(ses: Session): KhanTransport {
  return {
    async post(url, headers, body) {
      const res = await ses.fetch(url, { method: "POST", credentials: "include", headers, body });
      return { status: res.status, text: await res.text() };
    },
    async getCookie(name) {
      const [cookie] = await ses.cookies.get({ url: KHAN_ORIGIN, name });
      return cookie?.value ?? null;
    },
    async setCookie(name, value, maxAgeSeconds) {
      await ses.cookies.set({
        url: KHAN_ORIGIN,
        domain: ".khanacademy.org",
        name,
        value,
        secure: true,
        expirationDate: Math.floor(Date.now() / 1000) + maxAgeSeconds,
      });
    },
  };
}
