self.addEventListener("install", function(){ self.skipWaiting(); });
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener("notificationclick", function(e){
  e.notification.close();
  var k = (e.notification.data && e.notification.data.k) || 0;
  var scope = self.registration.scope;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(list){
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(scope) === 0) {
          list[i].postMessage({ open: k });
          return list[i].focus();
        }
      }
      return self.clients.openWindow(scope + "#h-" + k);
    })
  );
});
