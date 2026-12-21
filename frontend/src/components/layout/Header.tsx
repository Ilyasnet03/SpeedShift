import logoSpeedshift from '../../assets/logo-speedshift.jpeg';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, Menu, Moon, Sun } from 'lucide-react';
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
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const { user, logout } = useAuthStore();
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname]);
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
    <header className={`site-header sticky top-0 z-40 border-b backdrop-blur-xl backdrop-saturate-150 ${scrolled ? 'is-scrolled border-white/10 bg-carbon/85' : 'border-transparent bg-carbon/60'}${isAdminPage ? ' admin-header' : ''}`}>
      <div className={`mx-auto flex max-w-7xl items-center justify-between px-4 transition-[padding] duration-300 sm:px-6 lg:px-8 ${scrolled ? 'py-2.5' : 'py-4'}`}>
        <Link to="/catalog" className="admin-header__brand group flex shrink-0 items-center gap-2 sm:gap-3">
          <img src={logoSpeedshift} alt="SpeedShift" className="h-9 w-9 rounded-full object-cover ring-1 ring-white/10 transition duration-500 group-hover:rotate-[-8deg] sm:h-10 sm:w-10" />
          <div className={user ? 'hidden min-[440px]:block lg:hidden 2xl:block' : undefined}>
            <div className="font-display text-2xl uppercase leading-none text-white sm:text-3xl">SpeedShift</div>
            <div className="text-[10px] uppercase tracking-[0.32em] text-stone">{isRentalPage ? t('Location') : 'Marketplace'}</div>
          </div>
        </Link>

        <nav aria-label="Navigation principale" className="admin-header__desktop mx-3 hidden min-w-0 items-center gap-0.5 rounded-full border border-white/10 bg-white/5 p-1 lg:flex">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={item.to === '/messages' ? enableMessageNotifications : undefined} className={({ isActive }) => `press relative whitespace-nowrap rounded-full px-3 py-2 text-[13px] transition-colors xl:px-3.5 xl:text-sm ${isActive ? 'text-white' : 'text-stone hover:text-white'}`}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="header-nav-pill" className="absolute inset-0 rounded-full bg-ember shadow-[0_6px_18px_-6px_rgb(var(--accent-rgb)/0.7)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className="relative">{navLabel(item)}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="admin-header__desktop hidden shrink-0 items-center gap-2 lg:flex">
          <LanguageSwitcher />
          <NotificationLink />
          {compareCount > 0 && <Link to="/compare" className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white">{t('Comparateur')} ({compareCount})</Link>}
          {user ? (
            <div className="flex items-center gap-1.5">
              <Link to="/account" aria-label={`Mon compte (${user.firstName})`} className="press flex items-center gap-2 rounded-full p-1 text-sm text-white hover:bg-white/5 2xl:pr-3">
                <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-ember/15 text-xs font-semibold uppercase text-ember">{user.firstName?.charAt(0)}</span>
                <span className="hidden 2xl:inline">{user.firstName}</span>
              </Link>
              <button onClick={logout} aria-label={t('Déconnexion')} title={t('Déconnexion')} className="press rounded-full border border-white/10 bg-white/5 p-2 text-stone hover:bg-white/10 hover:text-white"><LogOut size={18} /></button>
            </div>
          ) : (
            <Link to="/login" className="btn-accent rounded-full px-4 py-2 text-sm font-medium">{t('Connexion')}</Link>
          )}
          <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'} className="press rounded-full border border-white/10 bg-white/5 p-2 text-stone hover:text-white">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="admin-header__mobile flex items-center gap-1.5 sm:gap-2 lg:hidden">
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
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="admin-header__mobile-menu overflow-hidden border-t border-white/10 bg-carbon lg:hidden">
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
