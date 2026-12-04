// API profile for the framework test kit (framework.test.ts, manual/db-stop.test.ts).
//
// TODO(test-breaker of job 1): fill PROFILE from docs/CONTRACT.md of the day.
// The maker cannot write here: the guard hook lets only breakers write breaker-tests/.
// While PROFILE is null, or a field is missing, every profile-dependent test FAILS with a
// clear message. Nothing is guessed and nothing is skipped (VERIFY.md §1, §5b).
//
// Do not copy another spec's values. The two blocks at the end are EXAMPLES only.

import { api, setErrorShape, uniqueEmail, type Res } from "./helpers.ts";

/** Lazy setup for the contention probe: one capacity-1 class, created once. */
let contentionSetup: Promise<{ classId: string }> | null = null;
async function getContentionClass(): Promise<string> {
  if (!contentionSetup) {
    contentionSetup = (async () => {
      const token = await getToken();
      const startsAt = new Date(Date.now() + 3600_000).toISOString();
      const created = await api(
        "POST",
        "/classes",
        { title: "Contention probe class", description: "framework kit", capacity: 1, starts_at: startsAt, duration_minutes: 60, price_cents: 0 },
        { token },
      );
      if (created.status !== 201) throw new Error(`contention setup: class create -> ${created.status} ${created.text}`);
      return { classId: created.body.id as string };
    })();
  }
  return (await contentionSetup).classId;
}

async function getToken(): Promise<string> {
  const email = uniqueEmail("fw");
  const password = "secret123";
  const reg = await api("POST", "/auth/register", { email, password, name: "Framework" });
  if (reg.status !== 201) throw new Error(`getToken: register -> ${reg.status} ${reg.text}`);
  const login = await api("POST", "/auth/login", { email, password });
  if (login.status !== 200 || !login.body?.token) throw new Error(`getToken: login -> ${login.status} ${login.text}`);
  return login.body.token as string;
}

export const PROFILE: ApiProfile | null = {
  prefix: "",
  idType: "uuid",
  missingId: "00000000-0000-4000-8000-000000000000",
  badId: "not-a-uuid",
  auth: "bearer",
  // idRoute MUST require auth: the framework kit's token cases (wrong secret,
  // alg:none) expect 401 on it, and GET /classes/:id is public per the spec.
  // GET /bookings/:id requires auth and returns 404 for unknown ids.
  // NOTE (harness finding, D-21): the kit's enumeration + long-id tests expect
  // 404 for wrong-format ids, but the spec mandates 400 for malformed uuids —
  // those 4 kit tests will fail against a spec-correct app; recorded, not hidden.
  idRoute: "/bookings/:id",
  postRoute: "/classes",
  nulProbe: {
    method: "POST",
    path: "/classes",
    body: {
      title: "A\u0000B",
      description: "nul probe",
      capacity: 10,
      starts_at: new Date(Date.now() + 3600_000).toISOString(),
      duration_minutes: 60,
      price_cents: 100,
    },
    auth: true,
  },
  getToken,
  errorCode: (body: any) => (typeof body?.error === "string" ? body.error : undefined),
  idRouteMethods: [],
  contended: {
    n: 50,
    run: async (i: number): Promise<Res> => {
      const classId = await getContentionClass();
      const token = await getToken();
      return api("POST", `/classes/${classId}/book`, undefined, { token });
    },
  },
};

export type ApiProfile = {
  /** Path prefix of the day's API: "" or "/api" (CONTRACT). Unknown-route probes use it. */
  prefix: string;
  /** Id type in paths (CONTRACT): "uuid" | "integer" | "code" (short string such as a short-link code). */
  idType: "uuid" | "integer" | "code";
  /** An id with the right format that does not exist (e.g. a random UUID, 999999999, "zzzzzzzz"). */
  missingId: string;
  /** An id with the WRONG format for idType, URL-safe (it is put in the path as is): e.g. "abc" for integer, "not-a-uuid" for uuid, "a.b" for a code. */
  badId: string;
  /** Card C1 mode: "none" (no auth anywhere), "bearer" (token / roles, `Authorization: Bearer`) or "header"
   *  (a credential in a custom header such as X-Api-Key; the CONTRACT names it, cards/C1 §2). */
  auth: "none" | "bearer" | "header";
  /** Required when auth = "header": the header name from the CONTRACT (e.g. "X-Api-Key"). */
  headerName?: string;
  /** A GET route template with ":id" (auth applies if auth is not "none"). Long-id, enumeration and DB-stop probes use it. */
  idRoute: string;
  /** A POST route that accepts a JSON body. Oversize / stalled body probes are sent here. */
  postRoute: string;
  /** A request whose body carries a string with a NUL byte (\u0000); the app must answer 400. */
  nulProbe: { method: string; path: string; body: Record<string, unknown>; auth: boolean };
  /** Required when auth = "bearer" or "header": a valid token / credential for a fresh random user (per the CONTRACT). */
  getToken?: () => Promise<string>;
  /** Reads the error code from an error body. Omit when the CONTRACT uses { error: { code, message } }. */
  errorCode?: (body: any) => string | undefined;
  /** Other methods the CONTRACT allows on idRoute's path (e.g. ["DELETE", "PATCH"]). Each gets the bad-id and missing-id probes. [] = GET only. */
  idRouteMethods?: string[];
  /** Card C2/C3 contention probe: run(i) sends the i-th of n parallel writes on ONE contended resource
   *  (partly overlapping where the spec has ranges). The kit asserts 0 × 5xx (only 2xx / 4xx).
   *  No contended write in the CONTRACT → { none: "<reason>" }: the test prints NOT RUN with that reason. */
  contended?: { n?: number; run: (i: number) => Promise<Res> } | { none: string };
  /** Routes that do NOT answer JSON on success (e.g. a 302 redirect). Each run() creates what it needs. */
  nonJson?: { name: string; run: () => Promise<Res>; status: number; header?: string }[];
};

export const PROFILE: ApiProfile | null = null;

/** Return the filled profile or throw a loud, explicit failure. Never skip, never guess. */
export function requireProfile(): ApiProfile {
  const p = PROFILE as ApiProfile | null;
  if (!p) {
    throw new Error(
      "breaker-tests/routes.ts is not filled: PROFILE is null. " +
        "The test-breaker of job 1 must fill it from docs/CONTRACT.md before these tests can pass.",
    );
  }
  const missing = (["prefix", "idType", "missingId", "badId", "auth", "idRoute", "postRoute", "nulProbe"] as const)
    .filter((k) => (p as any)[k] === undefined);
  if (missing.length) throw new Error(`routes.ts: PROFILE is missing ${missing.join(", ")}`);
  if (!p.idRoute.includes(":id")) throw new Error(`routes.ts: idRoute must contain ":id", got "${p.idRoute}"`);
  if (p.auth !== "none" && !p.getToken) throw new Error(`routes.ts: auth is "${p.auth}" but getToken is missing`);
  if (p.auth === "header" && !p.headerName) throw new Error("routes.ts: auth is \"header\" but headerName is missing");
  if (p.errorCode) setErrorShape(p.errorCode);
  return p;
}

/** Auth options for a request: a bearer token, a custom-header credential, or nothing (auth = "none"). */
export async function authOpts(p: ApiProfile): Promise<{ token?: string; headers?: Record<string, string> }> {
  if (p.auth === "bearer") return { token: await p.getToken!() };
  if (p.auth === "header") return { headers: { [p.headerName!]: await p.getToken!() } };
  return {};
}

/** Substitute an id into a route template. */
export const withId = (route: string, id: string) => route.replace(":id", id);

// Keep `api` referenced so the examples below type-check when uncommented.
void api;

/* ---------------------------------------------------------------------------
 * EXAMPLE A (bearer auth, integer ids, /api prefix). Do not uncomment as-is on the day.
 *
 * import { uniqueName } from "./helpers.ts";
 * export const PROFILE: ApiProfile | null = {
 *   prefix: "/api", idType: "integer", missingId: "999999999", badId: "abc", auth: "bearer",
 *   idRoute: "/api/bookings/:id", postRoute: "/api/bookings",
 *   nulProbe: { method: "POST", path: "/api/users/register", body: { username: "a\u0000b", password: "secret123" }, auth: false },
 *   getToken: async () => {
 *     const username = uniqueName("fw"), password = "secret123";
 *     await api("POST", "/api/users/register", { username, password });
 *     return (await api("POST", "/api/users/login", { username, password })).body.token;
 *   },
 * };
 *
 * EXAMPLE B (no auth, short-code ids, no prefix, a 302 redirect route).
 *
 * export const PROFILE: ApiProfile | null = {
 *   prefix: "", idType: "code", missingId: "zzzzzzzz", badId: "a.b", auth: "none",
 *   idRoute: "/api/links/:id/stats", postRoute: "/api/shorten",
 *   nulProbe: { method: "POST", path: "/api/shorten", body: { url: "https://a.b/\u0000" }, auth: false },
 *   nonJson: [{ name: "redirect", status: 302, header: "location", run: async () => {
 *     const c = (await api("POST", "/api/shorten", { url: "https://example.com/x" })).body.code;
 *     return api("GET", `/${c}`);
 *   } }],
 * };
 * ------------------------------------------------------------------------- */
