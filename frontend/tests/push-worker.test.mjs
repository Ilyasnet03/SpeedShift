import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const message = { title: 'Nouveau message de Karim T.', body: 'Bonjour', lang: 'fr', conversationId: 7, url: '/messages/7' };

async function push({ windows = [], endpoint = 'https://fcm.googleapis.com/fcm/send/x', data = { json: () => message } } = {}) {
  const handlers = {};
  const shown = [];
  const posted = [];
  const clients = windows.map((visibilityState) => ({ visibilityState, postMessage: (value) => posted.push(value.type) }));
  runInNewContext(source, {
    URL,
    self: {
      location: { hostname: 'speedshift.ma' },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      clients: { matchAll: async () => clients },
      registration: {
        pushManager: { getSubscription: async () => ({ endpoint }) },
        showNotification: async (title, options) => shown.push({ title, ...options })
      }
    }
  });
  let work;
  handlers.push({ data, waitUntil: (promise) => { work = promise; } });
  await work;
  return { shown, posted };
}

test('site fermé : la notification ouvre la conversation', async () => {
  const { shown } = await push();
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, message.title);
  assert.equal(shown[0].data.url, '/messages/7');
});

test('onglet masqué : notification, sans recharger la page (le message serait marqué lu)', async () => {
  const { shown, posted } = await push({ windows: ['hidden'] });
  assert.equal(shown.length, 1);
  assert.deepEqual(posted, []);
});

test('site à l’écran : la page est prévenue sans notification, sauf sur Safari', async () => {
  const visible = await push({ windows: ['visible'] });
  assert.equal(visible.shown.length, 0);
  assert.deepEqual(visible.posted, ['NEW_MESSAGE']);
  assert.equal((await push({ windows: ['visible'], endpoint: 'https://web.push.apple.com/x' })).shown.length, 1);
});

test('un contenu illisible est ignoré', async () => {
  assert.equal((await push({ data: null })).shown.length, 0);
});
