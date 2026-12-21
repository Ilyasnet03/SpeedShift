import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, RefreshCw, Share, SquarePlus, WifiOff, X } from 'lucide-react';
import { applyUpdate, isIos, promptInstall, usePwa } from '../lib/pwa';

const DISMISS_KEY = 'speedshift-install-dismissed';
const VISITS_KEY = 'speedshift-visits';
const DISMISS_DAYS = 14;

const recentlyDismissed = () => {
  const value = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - value < DISMISS_DAYS * 86400000;
};

/** Bannière d'installation (à partir de la 2e visite), avis de mise à jour et indicateur hors ligne. */
export function PwaPrompts() {
  const { installEvent, installed, updateReady, online } = usePwa();
  const [showInstall, setShowInstall] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    let visits = Number(localStorage.getItem(VISITS_KEY) ?? 0);
    if (!sessionStorage.getItem(`${VISITS_KEY}-counted`)) {
      visits += 1;
      localStorage.setItem(VISITS_KEY, String(visits));
      sessionStorage.setItem(`${VISITS_KEY}-counted`, '1');
    }
    if (installed || recentlyDismissed() || visits < 2) return;
    const timer = window.setTimeout(() => setShowInstall(true), 20000);
    return () => window.clearTimeout(timer);
  }, [installed]);

  const canInstall = !installed && (installEvent !== null || isIos());
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShowInstall(false);
    setIosHelp(false);
  };
  const install = async () => {
    if (installEvent) {
      const outcome = await promptInstall();
      if (outcome !== 'accepted') dismiss();
      setShowInstall(false);
    } else {
      setIosHelp(true);
    }
  };

  return (
    <>
      <AnimatePresence>
        {!online && (
          <motion.div role="status" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} className="pwa-offline">
            <WifiOff size={14} aria-hidden="true" /> Hors connexion — certaines données peuvent être anciennes.
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {updateReady ? (
          <motion.div key="update" role="status" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} className="pwa-card above-bottom-navigation">
            <span className="pwa-card__icon"><RefreshCw size={18} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="pwa-card__title">Nouvelle version disponible</p>
              <p className="pwa-card__text">Mettez à jour pour profiter des dernières améliorations.</p>
            </div>
            <button type="button" onClick={applyUpdate} className="btn-accent shrink-0 rounded-full px-4 py-2 text-sm font-semibold">Mettre à jour</button>
          </motion.div>
        ) : showInstall && canInstall && (
          <motion.div key="install" role="dialog" aria-label="Installer SpeedShift" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} className="pwa-card above-bottom-navigation">
            <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="pwa-card__title">Installer l'application SpeedShift</p>
              {iosHelp ? (
                <p className="pwa-card__text">Touchez <Share size={13} className="inline -translate-y-px" aria-label="Partager" /> puis « Sur l'écran d'accueil » <SquarePlus size={13} className="inline -translate-y-px" aria-hidden="true" />.</p>
              ) : (
                <p className="pwa-card__text">Accès en un geste, plein écran, plus rapide. Gratuit.</p>
              )}
            </div>
            {!iosHelp && <button type="button" onClick={() => void install()} className="btn-accent shrink-0 rounded-full px-4 py-2 text-sm font-semibold">Installer</button>}
            <button type="button" onClick={dismiss} aria-label="Plus tard" className="press shrink-0 rounded-full p-1.5 text-stone hover:bg-white/5 hover:text-white"><X size={16} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Bouton « Installer l'application » (pied de page, compte). Masqué si déjà installée ou non installable. */
export function InstallAppButton({ className = '' }: { className?: string }) {
  const { installEvent, installed } = usePwa();
  const [iosHelp, setIosHelp] = useState(false);
  if (installed || (!installEvent && !isIos())) return null;
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={() => (installEvent ? void promptInstall() : setIosHelp((value) => !value))} className={className}>
        <Download size={14} aria-hidden="true" className="inline" /> Installer l'application
      </button>
      {iosHelp && <span className="text-xs text-stone">Safari : Partager → « Sur l'écran d'accueil ».</span>}
    </span>
  );
}
