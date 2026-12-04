const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-6-r1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/illustrations/ukulele.svg',
  './assets/illustrations/guitar.svg',
  './assets/illustrations/piano.svg',
  './assets/illustrations/bass.svg',
  './assets/illustrations/harmonica.svg',
  './assets/illustrations/harmonium.svg',
  './src/core/config.js',
  './src/core/diagnostics.js',
  './src/core/date-utils.js',
  './src/core/contracts.js',
  './src/core/storage.js',
  './src/core/state.js',
  './src/core/navigation.js',
  './src/core/coach-speech.js',
  './src/coach/specialist-registry.js',
  './src/coach/evidence-adapter.js',
  './src/coach/decision-engine.js',
  './src/coach/phrase-library.js',
  './src/coach/language-composer.js',
  './src/coach/coach-profile.js',
  './src/coach/speech-engine.js',
  './src/coach/teacher-orchestrator.js',
  './src/coach/coach-integration.js',
  './src/core/visual-fidelity.js',
  './src/core/supabase-auth.js',
  './src/core/practice-session.js',
  './src/core/content-loader.js',
  './src/core/ui-components.js',
  './src/core/onboarding.js',
  './src/core/dashboard.js',
  './src/core/progress-migration.js',
  './src/core/plan-catalogue.js',
  './src/core/entitlements.js',
  './src/core/billing-boundary.js',
  './src/core/cloud-sync.js',
  './src/core/assessment-contracts.js',
  './src/core/assessment-audio.js',
  './src/core/assessment-placement.js',
  './src/core/assessment-engine.js',
  './src/core/assessment-store.js',
  './src/core/assessment-runtime.js',
  './src/core/personalised-practice.js',
  './src/core/achievement-catalogue.js',
  './src/core/achievement-engine.js',
  './src/core/achievement-store.js',
  './src/core/achievement-ui.js',
  './src/instruments/registry.js',
  './src/instruments/ukulele.js',
  './src/instruments/guitar.js',
  './src/instruments/piano.js',
  './src/instruments/bass.js',
  './src/instruments/harmonica.js',
  './src/instruments/harmonium.js',
  './src/instruments/index.js',
  './src/stage/activity-descriptor.js',
  './src/stage/instrument-renderers.js',
  './src/stage/activity-registry.js',
  './src/stage/stage-shell.js',
  './src/stage/stage-dom-adapter.js',
  './src/app/bootstrap.js',
  './packs/manifest.json',
  './packs/syllabus.json',
  './packs/syllabus_guitar.json',
  './packs/syllabus_piano.json',
  './packs/syllabus_harmonium.json',
  './packs/syllabus_bass.json',
  './packs/syllabus_harmonica.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      await cache.addAll(CORE_ASSETS);
    } catch (error) {
      try {
        await caches.delete(CACHE_NAME);
      } catch (_) {
        // Best-effort cleanup of incomplete candidate cache; preserve original install error.
      }
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && k.startsWith('qcoach-studio-')).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
