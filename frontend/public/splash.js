/*
 * Animation d'ouverture SpeedShift (une fois par session d'onglet / lancement de l'appli).
 * Fichier externe : la politique de sécurité (CSP) interdit les scripts en ligne.
 * Chargé dans <head> : décide avant l'affichage s'il faut jouer l'animation.
 */
(function () {
  var KEY = 'speedshift-splash';
  var root = document.documentElement;
  var seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; sessionStorage.setItem(KEY, '1'); } catch (e) { /* stockage indisponible */ }
  if (seen || /[?&]nosplash\b/.test(location.search)) {
    root.classList.add('no-splash');
    document.addEventListener('DOMContentLoaded', function () {
      var splash = document.getElementById('splash');
      if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
    }, { once: true });
    return;
  }

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOLD = reduce ? 650 : 2350;   // fin de l'entrée du logo et du nom
  var EXIT = reduce ? 250 : 650;    // durée de la sortie
  var started = Date.now();
  var leaving = false;

  function leave() {
    var splash = document.getElementById('splash');
    if (!splash || leaving) return;
    leaving = true;
    splash.classList.add('is-out');
    window.setTimeout(function () { if (splash.parentNode) splash.parentNode.removeChild(splash); }, EXIT);
  }

  function arm() {
    var splash = document.getElementById('splash');
    if (!splash) return;
    // Un toucher ou une touche passe l'animation.
    splash.addEventListener('pointerdown', leave, { once: true });
    window.addEventListener('keydown', leave, { once: true });
    window.setTimeout(leave, Math.max(0, HOLD - (Date.now() - started)));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm, { once: true });
  else arm();
})();
