import { InstallAppButton } from '../PwaPrompts';
import { Link } from 'react-router-dom';
import { useT } from '../../lib/i18n';
import { reopenConsent } from '../../lib/consent';

export function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-white/10 bg-[#0a0b0d]">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 text-sm text-stone sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <div className="font-display text-3xl uppercase text-white">SpeedShift</div>
          <p className="mt-2 max-w-md text-stone/80">{t('Marketplace premium pour les passionnés de deux-roues, voitures et machines sportives.')}</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Link to="/about" className="hover:text-white">{t('À propos')}</Link>
          <Link to="/safety" className="hover:text-white">{t('Conseils anti-arnaque')}</Link>
          <Link to="/contact" className="hover:text-white">{t('Contact')}</Link>
          <Link to="/cgu" className="hover:text-white">CGU</Link>
          <Link to="/confidentialite" className="hover:text-white">Confidentialité</Link>
          <Link to="/mentions-legales" className="hover:text-white">Mentions légales</Link>
          <Link to="/suppression-compte" className="hover:text-white">Supprimer mon compte</Link>
          <button type="button" onClick={reopenConsent} className="hover:text-white">Gérer les cookies</button>
          <InstallAppButton className="hover:text-white" />
        </div>
      </div>
    </footer>
  );
}
