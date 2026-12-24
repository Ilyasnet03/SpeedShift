// Crée (une seule fois) les moniteurs UptimeRobot de SpeedShift et y rattache tous les contacts d'alerte
// du compte (application mobile, e-mail...).
//
// Clé : la « Main API Key » d'UptimeRobot (Integrations & API > API), jamais commitée.
// Elle est lue, dans l'ordre : variable UPTIMEROBOT_API_KEY, fichier .env à la racine du projet
// (première variable dont le nom contient « UPTIME »), fichier %USERPROFILE%\.uptimerobot-key.
// Sa valeur n'est jamais affichée.
//
//   node scripts/uptimerobot-setup.mjs --check    -> liste seulement (aucune modification)
//   node scripts/uptimerobot-setup.mjs --paused   -> crée ce qui manque, en pause (avant le déploiement)
//   node scripts/uptimerobot-setup.mjs            -> crée ce qui manque et active les moniteurs

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MONITORS = [
  {
    friendly_name: 'SpeedShift – API + base de données',
    // Adresse directe du serveur tant que le relais speedshift.ma/api n'est pas actif sur Render.
    url: 'https://speedshift-api.onrender.com/api/status',
    type: 2, // Keyword
    keyword_type: 2, // alerte quand le mot-clé est ABSENT
    keyword_value: 'SPEEDSHIFT_UP'
  },
  {
    friendly_name: 'SpeedShift – Site',
    url: 'https://speedshift.ma/',
    type: 1 // HTTP(s)
  }
];
const INTERVAL_SECONDS = 300;

function keyFromDotEnv() {
  try {
    const file = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]*UPTIME[A-Za-z0-9_]*)\s*=\s*(.*)$/i);
      if (!match) continue;
      const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
      if (value) {
        console.log(`Clé lue dans .env (variable ${match[1]})`);
        return value;
      }
    }
  } catch {
    // pas de .env
  }
  return '';
}

function readKey() {
  const fromEnv = process.env.UPTIMEROBOT_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  const fromDotEnv = keyFromDotEnv();
  if (fromDotEnv) return fromDotEnv;
  try {
    return readFileSync(join(homedir(), '.uptimerobot-key'), 'utf8').trim();
  } catch {
    return '';
  }
}

const apiKey = readKey();
if (!apiKey) {
  console.error('Clé absente : définissez UPTIMEROBOT_API_KEY ou créez le fichier ~/.uptimerobot-key.');
  process.exit(1);
}

async function call(method, params = {}) {
  const body = new URLSearchParams({ api_key: apiKey, format: 'json', ...params });
  const response = await fetch(`https://api.uptimerobot.com/v2/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.stat !== 'ok') {
    const detail = data.error ? `${data.error.type ?? ''} ${data.error.message ?? ''}`.trim() : `HTTP ${response.status}`;
    throw new Error(`${method} : ${detail}`);
  }
  return data;
}

const checkOnly = process.argv.includes('--check');
const paused = process.argv.includes('--paused');
const setStatus = (id, status) => call('editMonitor', { id: String(id), status: String(status) }); // 0 pause, 1 actif

const { alert_contacts: contacts = [] } = await call('getAlertContacts');
// État 0 : contact jamais validé. Les autres (1, 2) reçoivent les alertes selon le compte.
const activeContacts = contacts.filter((contact) => String(contact.status) !== '0');
console.log(`Contacts d'alerte rattachés : ${activeContacts.length}`);
for (const contact of activeContacts) console.log(`  - ${contact.friendly_name || 'sans nom'} (type ${contact.type})`);
if (activeContacts.length === 0) {
  console.warn('Aucun contact actif : installez l\'application UptimeRobot et connectez-vous, ou validez votre e-mail.');
}

const { monitors: existing = [] } = await call('getMonitors', { limit: '50' });
const alertContacts = activeContacts.map((contact) => `${contact.id}_0_0`).join('-');

for (const monitor of MONITORS) {
  const found = existing.find((item) => item.url === monitor.url);
  if (found) {
    console.log(`Déjà présent : ${monitor.friendly_name} (état ${found.status})`);
    if (!checkOnly && alertContacts) {
      await call('editMonitor', { id: String(found.id), alert_contacts: alertContacts });
      console.log('  contacts d\'alerte rattachés');
    }
    if (!checkOnly) {
      await setStatus(found.id, paused ? 0 : 1);
      console.log(paused ? '  en pause' : '  activé');
    }
    continue;
  }
  if (checkOnly) {
    console.log(`Manquant : ${monitor.friendly_name}`);
    continue;
  }
  const params = Object.fromEntries(Object.entries({ ...monitor, interval: INTERVAL_SECONDS }).map(([k, v]) => [k, String(v)]));
  if (alertContacts) params.alert_contacts = alertContacts;
  const created = await call('newMonitor', params);
  if (paused && created.monitor?.id) await setStatus(created.monitor.id, 0);
  console.log(`Créé : ${monitor.friendly_name} (id ${created.monitor?.id})${paused ? ', en pause' : ''}`);
}
