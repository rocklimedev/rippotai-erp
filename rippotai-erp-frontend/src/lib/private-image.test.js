import test from "node:test";
import { setImmediate } from "node:timers";
import assert from "node:assert/strict";
import { acquirePrivateImage } from "./private-image.js";
import { API_URL } from "./config.js";

test("procurement previews use the API with the original signed query, including NAS images", async () => {
  for (const prefix of ["procurement-", "procurement-nas-", "snags-"]) {
    const key = `private-${prefix}00000000-0000-4000-8000-000000000000.png`;
    const query = "?expires=1234567890&signature=sample";
    const src = `https://media.example.com/${key}${query}`;
    const lease = acquirePrivateImage(src, async (url, options) => {
      assert.equal(url, prefix === "snags-" ? src : `${API_URL}/cdn/private/${key}${query}`);
      assert.equal(options.credentials, "omit");
      return new Response("test image");
    });
    await lease.promise;
    lease.release();
  }
  // Allow deferred object URL disposal before the next test instruments it.
  await new Promise((resolve) => setTimeout(resolve, 0));
});

test("shares measuring/visible downloads, limits concurrency, and releases blobs", async () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  let active = 0;
  let peak = 0;
  let calls = 0;
  const revoked = [];
  const request = async () => {
    calls++;
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setImmediate(resolve));
    active--;
    return { ok: true, blob: async () => new Blob(["photo"]) };
  };
  URL.createObjectURL = () => `blob:${calls}`;
  URL.revokeObjectURL = (url) => revoked.push(url);
  try {
    const leases = Array.from({ length: 8 }, (_, i) => acquirePrivateImage(`https://cdn/private-${i}.jpg`, request));
    const duplicate = acquirePrivateImage("https://cdn/private-0.jpg", request);
    assert.equal(duplicate.promise, leases[0].promise);
    await Promise.all(leases.map((lease) => lease.promise));
    assert.equal(calls, 8);
    assert.equal(peak, 2);
    leases.forEach((lease) => lease.release());
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(revoked.length, 7);
    duplicate.release();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(revoked.length, 8);
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});

test("retries server failures but does not retry expired signatures", async () => {
  let calls = 0;
  const request = async () => ({ ok: false, status: ++calls < 3 ? 500 : 403 });
  const lease = acquirePrivateImage("https://cdn/retry.jpg", request);
  try {
    await assert.rejects(lease.promise, /403/);
    assert.equal(calls, 3);
  } finally {
    lease.release();
  }
});
