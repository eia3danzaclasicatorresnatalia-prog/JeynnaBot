// JeynaaBot Service Worker
const CACHE_NAME = 'jeynaabot-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Network-first strategy for an AI app (needs internet)
  event.respondWith(
    fetch(event.request).catch(() => {
      return new Response("Estás desconectado. JeynaaBot necesita internet para funcionar.", {
        headers: { 'Content-Type': 'text/plain' }
      });
    })
  );
});