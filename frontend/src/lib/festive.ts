import { useSyncExternalStore } from 'react';

/** Période des fêtes : du 1er décembre au 6 janvier inclus. */
export function isFestiveSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/** Passage à la nouvelle année : 31 décembre et 1er janvier. */
export function isNewYearWindow(date = new Date()) {
  return (date.getMonth() === 11 && date.getDate() === 31) || (date.getMonth() === 0 && date.getDate() === 1);
}

/** L'année que l'on fête : celle qui arrive le 31 décembre, celle en cours le 1er janvier. */
export function celebratedYear(date = new Date()) {
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
}

/** Prix maximal (DH) d'une pièce ou d'un accessoire pour afficher le badge « Idée cadeau ». */
export const GIFT_PRICE_LIMIT = 1500;

/* Préférence « neige » mémorisée sur l'appareil, partagée entre tous les composants. */
const SNOW_KEY = 'speedshift-snow';
const listeners = new Set<() => void>();

function readSnow() {
  try { return localStorage.getItem(SNOW_KEY) !== 'off'; } catch { return true; }
}

export function setSnowEnabled(enabled: boolean) {
  try { localStorage.setItem(SNOW_KEY, enabled ? 'on' : 'off'); } catch { /* stockage indisponible */ }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === SNOW_KEY) listener(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

export function useSnowEnabled() {
  return useSyncExternalStore(subscribe, readSnow, () => true);
}
