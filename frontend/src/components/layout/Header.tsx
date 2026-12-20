import logoSpeedshift from '../../assets/logo-speedshift.jpeg';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Moon, Sun } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useCompareStore } from '../../store/compareStore';
import { useT } from '../../lib/i18n';
import { NotificationLink } from '../../Notifications';
import { LanguageSwitcher, useUnreadCount } from '../../features';

export const appNavItems = [
  { label: 'Favoris', to: '/favorites' },
  { label: 'Market', to: '/catalog' },
  { label: 'Location', to: '/location' },
  { label: 'Mes annonces', to: '/my-listings' },
  { label: 'Poster une annonce', to: '/sell' }
];

export function enableMessageNotifications() {
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission();
  }
}

export function Header({ theme, onToggleTheme }: { theme: 'dark' | 'light'; onToggleTheme: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { pathname } = useLocation();
  const isAdminPage = pathname === '/admin';
  const isRentalPage = pathname === '/location' || pathname.startsWith('/location/') || pathname === '/agence';
  const t = useT();
  const compareCount = useCompareStore((state) => state.ids.length);
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const unreadCount = unread?.count ?? 0;

  const navItems = user
    ? [...appNavItems, ...(user.role === 'AGENCY' ? [{ label: 'Mon agence', to: '/agence' }] : []), { label: 'Messages', to: '/messages' }, ...(user.role === 'ADMIN' ? [{ label: 'Administration', to: '/admin' }] : [])]
    : [{ label: 'Market', to: '/catalog' }, { label: 'Location', to: '/location' }, { label: 'Vendre', to: '/sell' }];
  const navLabel = (item: { label: string; to: string }) => (
    <span className="relative inline-flex items-center">
      {t(item.label)}
      {item.to === '/messages' && unreadCount > 0 && <span aria-label={`${unreadCount} message${unreadCount === 1 ? '' : 's'} non lu${unreadCount === 1 ? '' : 's'}`} className="absolute -right-3 -top-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </span>
  );

  return (
    <header className={`sticky top-0 z-40 border-b border-white/10 bg-carbon/90 backdrop-blur${isAdminPage ? ' admin-header' : ''}`}>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link to="/catalog" className="admin-header__brand flex items-center gap-2 sm:gap-3">
          <img src={logoSpeedshift} alt="SpeedShift" className="h-9 w-9 rounded-full object-cover sm:h-10 sm:w-10" />
          <div>
            <div className="font-display text-2xl uppercase leading-none text-white sm:text-3xl">SpeedShift</div>
            <div className="text-[10px] uppercase tracking-[0.32em] text-stone">{isRentalPage ? t('Location') : 'Marketplace'}</div>
          </div>
        </Link>

        <nav aria-label="Navigation principale" className="admin-header__desktop hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1 md:flex">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={item.to === '/messages' ? enableMessageNotifications : undefined} className={({ isActive }) => `rounded-full px-4 py-2 text-sm transition ${isActive ? 'bg-ember text-white' : 'text-stone hover:text-white'}`}>
              {navLabel(item)}
            </NavLink>
          ))}
        </nav>

        <div className="admin-header__desktop hidden items-center gap-3 md:flex">
          <LanguageSwitcher />
          <NotificationLink />
          {compareCount > 0 && <Link to="/compare" className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white">{t('Comparateur')} ({compareCount})</Link>}
          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-white">{user.firstName}</span>
              <button onClick={logout} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white">{t('Déconnexion')}</button>
            </div>
          ) : (
            <Link to="/login" className="rounded-full bg-ember px-4 py-2 text-sm font-medium text-white">{t('Connexion')}</Link>
          )}
          <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'} className="rounded-full border border-white/10 bg-white/5 p-2 text-stone transition hover:text-white">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="admin-header__mobile flex items-center gap-2 md:hidden">
          <div className={isAdminPage ? 'admin-header__language' : undefined}><LanguageSwitcher /></div>
          <NotificationLink />
          <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} className="rounded-full border border-white/10 p-2 text-stone">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen} className="rounded-full border border-white/10 p-2 text-stone" onClick={() => setMenuOpen(!menuOpen)}>
            <Menu size={18} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="admin-header__mobile-menu border-t border-white/10 bg-carbon md:hidden">
            <nav aria-label="Navigation mobile" className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4">
              {isAdminPage && <div className="admin-header__menu-language"><LanguageSwitcher /></div>}
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className="rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5" onClick={() => { if (item.to === '/messages') enableMessageNotifications(); setMenuOpen(false); }}>
                  {navLabel(item)}
                </NavLink>
              ))}
              {user ? (
                <button onClick={() => { logout(); setMenuOpen(false); }} className="self-start rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5">{t('Déconnexion')}</button>
              ) : (
                <NavLink to="/login" className="rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5" onClick={() => setMenuOpen(false)}>{t('Connexion')}</NavLink>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
