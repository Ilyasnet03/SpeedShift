import { builtInDictionary, useLangStore, type Lang } from './i18n';

/**
 * Traduction de toute l'interface affichée, sans toucher aux composants.
 *
 * Les textes sont écrits en français dans le code. En anglais ou en arabe, on remplace le texte
 * des nœuds affichés (et les attributs placeholder, aria-label, title) par sa traduction,
 * prise dans un dictionnaire chargé à la demande. Un texte absent du dictionnaire reste tel quel :
 * les contenus des utilisateurs (titres, descriptions, messages) ne sont donc jamais modifiés.
 * Les nombres sont gérés : « 12 annonces » se traduit grâce à l'entrée « # annonces ».
 * Une partie libre (titre d'annonce, ville…) s'écrit « * » : « Voir l'annonce * » → « View listing * ».
 *
 * React reste maître du DOM : on ne change que la valeur d'un nœud texte, jamais sa structure.
 * Quand React réécrit un texte, l'observateur le retraduit ; en revenant au français,
 * on remet les textes d'origine.
 */

type Dictionary = Map<string, string>;
const ATTRIBUTES = ['placeholder', 'aria-label', 'title'] as const;
const SKIP = 'script,style,textarea,code,pre,[translate="no"],.notranslate,[contenteditable="true"]';
const NUMBER = /\d+(?:[\u00a0\u202f ,.]\d{3})*(?:[.,]\d+)?/g;

let dictionary: Dictionary | null = null;
let patterns: Dictionary | null = null;
let wildcards: { pattern: RegExp; output: string }[] = [];
let current: Lang = 'fr';
let observer: MutationObserver | null = null;
let applying = false;
let originalTitle: string | null = null;

const texts = new Map<Text, { original: string; shown: string }>();
const attributes = new Map<Element, Map<string, { original: string; shown: string }>>();

async function load(lang: Exclude<Lang, 'fr'>): Promise<Dictionary> {
  const file = lang === 'en' ? await import('../locales/en.json') : await import('../locales/ar.json');
  const entries = { ...(file.default as Record<string, string>), ...builtInDictionary(lang) };
  return new Map(Object.entries(entries).map(([fr, translated]) => [normalize(fr), translated]));
}

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

/** Espace insécable dans les nombres : avec une espace simple, l'arabe affiche « 000 95 » au lieu de « 95 000 ». */
const unbroken = (number: string) => number.replace(/ /g, '\u00a0');

function translateCore(core: string): string | null {
  if (!dictionary || !/[A-Za-zÀ-ÿ]/.test(core)) return null;
  const exact = dictionary.get(core);
  if (exact != null) return exact;
  const numbers = core.match(NUMBER);
  if (numbers && patterns) {
    const pattern = patterns.get(core.replace(NUMBER, '#'));
    if (pattern != null) {
      let index = 0;
      return pattern.replace(/#/g, () => unbroken(numbers[index++] ?? '#'));
    }
  }
  for (const { pattern, output } of wildcards) {
    const match = pattern.exec(core);
    if (!match) continue;
    let index = 1;
    return output.replace(/[#*]/g, (symbol) => symbol === '#' ? unbroken(match[index++] ?? '') : match[index++] ?? '');
  }
  return null;
}

/** « Voir *, # DH par jour » → /^Voir (.+?), (nombre) DH par jour$/ ; la sortie reprend les parties dans le même ordre. */
function compileWildcard(french: string, output: string) {
  const source = french.split(/([#*])/).map((part) => part === '*' ? '(.+?)' : part === '#' ? `(${NUMBER.source})` : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
  return { pattern: new RegExp(`^${source}$`), output };
}

/** Traduit un texte en gardant ses espaces de début et de fin (ils séparent les morceaux d'une phrase). */
export function translateText(text: string): string {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  if (!match || !match[2]) return text;
  const translated = translateCore(normalize(match[2]));
  return translated == null ? text : match[1] + translated + match[3];
}

function skipped(element: Element | null) {
  return !element || element.closest(SKIP) != null;
}

function translateTextNode(node: Text) {
  const value = node.nodeValue ?? '';
  const record = texts.get(node);
  if (record && value === record.shown) return;
  if (skipped(node.parentElement)) return;
  const shown = translateText(value);
  if (shown === value) {
    texts.delete(node);
    return;
  }
  texts.set(node, { original: value, shown });
  node.nodeValue = shown;
}

function translateAttributes(element: Element) {
  if (skipped(element)) return;
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value == null) continue;
    const saved = attributes.get(element)?.get(name);
    if (saved && value === saved.shown) continue;
    const shown = translateText(value);
    if (shown === value) continue;
    if (!attributes.has(element)) attributes.set(element, new Map());
    attributes.get(element)!.set(name, { original: value, shown });
    element.setAttribute(name, shown);
  }
}

function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const element = root as Element;
  if (skipped(element)) return;
  translateAttributes(element);
  element.querySelectorAll('[placeholder],[aria-label],[title]').forEach(translateAttributes);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) translateTextNode(node as Text);
}

function translateTitle() {
  const title = document.title;
  if (originalTitle != null && title === translateTitleText(originalTitle)) return;
  originalTitle = title;
  const shown = translateTitleText(title);
  if (shown !== title) document.title = shown;
}

function translateTitleText(title: string) {
  return title.split(' | ').map(translateText).join(' | ');
}

function forgetDetached() {
  for (const node of texts.keys()) if (!node.isConnected) texts.delete(node);
  for (const element of attributes.keys()) if (!element.isConnected) attributes.delete(element);
}

function restore() {
  observer?.disconnect();
  observer = null;
  for (const [node, { original, shown }] of texts) if (node.isConnected && node.nodeValue === shown) node.nodeValue = original;
  for (const [element, saved] of attributes) {
    for (const [name, { original, shown }] of saved) if (element.getAttribute(name) === shown) element.setAttribute(name, original);
  }
  texts.clear();
  attributes.clear();
  if (originalTitle != null && document.title === translateTitleText(originalTitle)) document.title = originalTitle;
  originalTitle = null;
}

function observe() {
  observer?.disconnect();
  observer = new MutationObserver((mutations) => {
    if (applying) return;
    applying = true;
    try {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') translateTextNode(mutation.target as Text);
        else if (mutation.type === 'attributes') translateAttributes(mutation.target as Element);
        else mutation.addedNodes.forEach(translateTree);
      }
      translateTitle();
      if (texts.size > 4000) forgetDetached();
    } finally {
      applying = false;
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRIBUTES] });
  const title = document.querySelector('title');
  if (title) observer.observe(title, { subtree: true, childList: true, characterData: true });
}

async function apply(lang: Lang) {
  current = lang;
  if (lang === 'fr') {
    restore();
    dictionary = null;
    patterns = null;
    wildcards = [];
    return;
  }
  const loaded = await load(lang);
  if (current !== lang) return; // la langue a changé pendant le chargement
  restore();
  dictionary = loaded;
  patterns = new Map([...loaded].filter(([fr]) => fr.includes('#') && !fr.includes('*')));
  wildcards = [...loaded].filter(([fr]) => fr.includes('*')).map(([fr, out]) => compileWildcard(fr, out));
  applying = true;
  try {
    translateTree(document.body);
    translateTitle();
  } finally {
    applying = false;
  }
  observe();
}

/** À appeler une fois au démarrage : suit la langue choisie (FR / EN / AR). */
export function startDomTranslation() {
  void apply(useLangStore.getState().lang);
  useLangStore.subscribe((state, previous) => {
    if (state.lang !== previous.lang) void apply(state.lang);
  });
}
