// Shows push notifications. It doesn't cache anything, so stock numbers are always live.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* shown with the defaults below */ }
  e.waitUntil((async () => {
    await self.registration.showNotification(m.title || "Jade Physio", {
      body: m.body || "", icon: "/icon-192.png", badge: "/badge.png", tag: m.tag, renotify: Boolean(m.tag),
      data: { link: typeof m.link === "string" && m.link.startsWith("/") && !m.link.startsWith("//") ? m.link : "/notifications" },
    });
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage("refresh");
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.link, self.location.origin).href;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    return open.navigate(url).catch(() => self.clients.openWindow(url));
  })());
});
