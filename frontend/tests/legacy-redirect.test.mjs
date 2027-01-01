import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// La redirection vit dans un fichier externe (la CSP interdit les scripts en ligne), chargé en tête de index.html.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.match(html, /<head>[\s\S]*<script src="\/host-redirect\.js"><\/script>[\s\S]*<\/head>/, 'index.html must load /host-redirect.js in <head>');
const script = readFileSync(new URL('../public/host-redirect.js', import.meta.url), 'utf8');

function redirectFor(url) {
  const location = new URL(url);
  let destination;
  location.replace = (value) => { destination = value; };
  runInNewContext(script, { window: { location } });
  return destination;
}

test('redirects old frontend URLs while preserving the path, query and fragment', () => {
  assert.equal(redirectFor('https://speedshift-web.onrender.com/'), 'https://www.speedshift.ma/');
  assert.equal(
    redirectFor('https://speedshift-web.onrender.com/catalog?search=moto#results'),
    'https://www.speedshift.ma/catalog?search=moto#results'
  );
});

test('does not redirect the current site or local development', () => {
  assert.equal(redirectFor('https://speedshift.ma/catalog'), undefined);
  assert.equal(redirectFor('https://www.speedshift.ma/catalog'), undefined);
  assert.equal(redirectFor('http://localhost:5173/catalog'), undefined);
});
