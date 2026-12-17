export function watchUpdates(registration, notify) {
  const workers = navigator.serviceWorker;
  let controller = workers.controller;
  let applying = false;

  // Workbox removes obsolete precache entries during activation.
  function apply() {
    if (!registration.waiting || workers.controller !== controller) {
      window.location.reload();
      return;
    }
    applying = true;
    registration.waiting.postMessage({ type: "SKIP_WAITING" });
  }

  workers.addEventListener("controllerchange", () => {
    if (!controller) {
      controller = workers.controller;
    } else if (applying) {
      window.location.reload();
    } else {
      // Another tab activated the update. Preserve unsaved work here.
      notify(apply);
    }
  });

  function watchInstall() {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && controller) notify(apply);
    });
  }

  registration.addEventListener("updatefound", watchInstall);
  watchInstall();
  if (registration.waiting) notify(apply);

  async function check() {
    if (document.hidden || !navigator.onLine || registration.installing) return;
    if (registration.waiting) return notify(apply);
    try {
      await registration.update();
    } catch {
      // Retry on reconnect or the next scheduled check.
    }
  }

  document.addEventListener("visibilitychange", check);
  window.addEventListener("online", check);
  window.setInterval(check, 5 * 60 * 1000);
}
