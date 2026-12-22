// Where a signed-out member is sent back to after signing in.
//
// Until now every Collective page threw this away: they all redirected to a
// bare /collective/login/, so any link into the Collective lost its
// destination at the login wall. The pages now use loginUrlFor, which makes
// these rules load-bearing rather than decorative.

import test from "node:test";
import assert from "node:assert/strict";

import { safeNext, loginUrlFor, rememberNext, takeNext } from "../src/lib/collective-next.js";

// --- what counts as a destination ----------------------------------------

test("a path inside the Collective is kept", () => {
  assert.equal(safeNext("/collective/resources/"), "/collective/resources/");
  assert.equal(safeNext("/collective/portal/"), "/collective/portal/");
});

test("a folder deep link keeps its query string", () => {
  // The whole point of the emailed link: ?folder= has to survive the trip
  // through the login page, or it opens the grid and the member has to hunt.
  const path = "/collective/resources/?folder=fld_abc123";
  assert.equal(safeNext(path), path);
  assert.equal(
    loginUrlFor(path),
    "/collective/login/?next=%2Fcollective%2Fresources%2F%3Ffolder%3Dfld_abc123"
  );
});

test("anywhere outside the Collective is refused", () => {
  for (const bad of [
    "https://evil.example/steal",
    "//evil.example",
    "/admin",
    "/guru/",
    "javascript:alert(1)",
    "",
  ]) {
    assert.equal(safeNext(bad), "", `${bad} should not be accepted`);
  }
});

test("a backslash or a control character is refused", () => {
  assert.equal(safeNext("/collective/\\evil.example"), "");
  assert.equal(safeNext("/collective/portal/\n"), "/collective/portal/");
  assert.equal(safeNext("/collective/por\u0000tal/"), "");
});

test("it will not send someone back to login or verify, which would loop", () => {
  assert.equal(safeNext("/collective/login/"), "");
  assert.equal(safeNext("/collective/verify/?token=abc"), "");
});

test("a non-string is refused rather than thrown at", () => {
  for (const bad of [null, undefined, 42, {}, []]) {
    assert.equal(safeNext(bad), "");
  }
});

// --- the login URL --------------------------------------------------------

test("with nothing worth remembering it is the plain login page", () => {
  assert.equal(loginUrlFor(""), "/collective/login/");
  assert.equal(loginUrlFor("https://evil.example"), "/collective/login/");
});

// --- surviving the new tab ------------------------------------------------

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("a destination survives being stored and read back once", () => {
  const s = fakeStorage();
  const path = "/collective/resources/?folder=fld_abc123";
  assert.equal(rememberNext(s, path), path);
  assert.equal(takeNext(s), path);
  // Read once only, so a later ordinary sign-in is not hijacked by it.
  assert.equal(takeNext(s), "");
});

test("a destination older than the sign-in link itself is dropped", () => {
  const s = fakeStorage();
  const t0 = Date.parse("2026-12-22T00:00:00Z");
  rememberNext(s, "/collective/portal/", t0);
  const dayLater = t0 + 24 * 60 * 60 * 1000 + 1000;
  assert.equal(takeNext(s, dayLater), "");
});

test("storing a refused destination clears any earlier one", () => {
  const s = fakeStorage();
  rememberNext(s, "/collective/portal/");
  assert.equal(rememberNext(s, "https://evil.example"), "");
  assert.equal(takeNext(s), "", "the old destination must not linger");
});

test("unreadable storage is survived, not thrown from", () => {
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); },
    removeItem() { throw new Error("denied"); },
  };
  assert.equal(rememberNext(broken, "/collective/portal/"), "/collective/portal/");
  assert.equal(takeNext(broken), "");
});
