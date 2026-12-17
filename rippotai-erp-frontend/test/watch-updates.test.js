import test from "node:test";
import assert from "node:assert/strict";
import { watchUpdates } from "../src/lib/watch-updates.js";

test("checks visible tabs and waits for activation before reloading", async () => {
  const workers = new EventTarget();
  const registration = new EventTarget();
  const page = new EventTarget();
  let checks = 0, reloads = 0, apply, message;
  registration.update = async () => checks++;
  globalThis.document = new EventTarget();
  globalThis.window = Object.assign(page, {
    setInterval: (fn) => { page.tick = fn; },
    location: { reload: () => reloads++ },
  });
  Object.assign(navigator, { serviceWorker: workers, onLine: true });
  watchUpdates(registration, (action) => { apply = action; });
  workers.controller = {};
  workers.dispatchEvent(new Event("controllerchange"));
  assert.equal(apply, undefined);
  document.hidden = true;
  await page.tick();
  assert.equal(checks, 0);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(checks, 1);
  const worker = new EventTarget();
  registration.installing = worker;
  registration.dispatchEvent(new Event("updatefound"));
  registration.waiting = worker;
  worker.postMessage = (data) => { message = data; };
  worker.state = "installed";
  worker.dispatchEvent(new Event("statechange"));
  apply();
  assert.deepEqual(message, { type: "SKIP_WAITING" });
  assert.equal(reloads, 0);
  workers.controller = worker;
  workers.dispatchEvent(new Event("controllerchange"));
  assert.equal(reloads, 1);
});
