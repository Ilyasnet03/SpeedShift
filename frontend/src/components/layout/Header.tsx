import logoSpeedshift from '../../assets/logo-speedshift.jpeg';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, GitCompareArrows, Heart, LogOut, Menu, MessageCircle, Moon, Plus, ShieldCheck, Sun, UserRound, type LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useCompareStore } from '../../store/compareStore';
import { useT } from '../../lib/i18n';
import { isFestiveSeason } from '../../lib/festive';
import { ChristmasLights, SantaRider, useFestiveFavicon } from '../Festive';
import { NotificationLink } from '../../Notifications';
import { LanguageSwitcher, useUnreadCount } from '../../features';

export const appNavItems = [
  { label: 'Favoris', to: '/favorites' },
  { label: 'Market', to: '/catalog' },
  { label: 'Location', to: '/location' },
  { label: 'Mes annonces', to: '/my-listings' },
  { label: 'Poster une annonce', to: '/sell' }
];

/** Petit bonnet de Noël posé sur le logo, décoratif uniquement. */
function SantaHat() {
  return (
    <svg className="santa-hat" viewBox="0 0 32 28" aria-hidden="true" focusable="false">
      <path className="santa-hat__cone" d="M5 21 C 7 11, 13 4, 21 4 C 25 4, 28 7, 29 12 C 26 10, 23 10, 21 12 C 22 15, 24 18, 25 21 Z" />
      <path className="santa-hat__shade" d="M21 12 C 22 15, 24 18, 25 21 L 19 21 C 19 17, 20 14, 21 12 Z" />
      <rect className="santa-hat__brim" x="3" y="19.5" width="24" height="6" rx="3" />
      <circle className="santa-hat__pompom" cx="28.5" cy="13" r="3.2" />
    </svg>
  );
}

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
  const festive = isFestiveSeason();
  const showFestive = festive && !isAdminPage;
  useFestiveFavicon(festive);
  const compareCount = useCompareStore((state) => state.ids.length);
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const unreadCount = unread?.count ?? 0;

  const navItems = user
    ? [...appNavItems, ...(user.role === 'AGENCY' ? [{ label: 'Mon agence', to: '/agence' }] : []), { label: 'Messages', to: '/messages' }, ...(user.role === 'ADMIN' ? [{ label: 'Administration', to: '/admin' }] : [])]
    : [{ label: 'Market', to: '/catalog' }, { label: 'Location', to: '/location' }, { label: 'Vendre', to: '/sell' }];
  const desktopNav = user
    ? [{ label: 'Market', to: '/catalog' }, { label: 'Location', to: '/location' }, { label: 'Mes annonces', to: '/my-listings' }, ...(user.role === 'AGENCY' ? [{ label: 'Mon agence', to: '/agence' }] : [])]
    : [{ label: 'Market', to: '/catalog' }, { label: 'Location', to: '/location' }];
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
          <span className="relative shrink-0">
            <img src={logoSpeedshift} alt="SpeedShift" className="h-9 w-9 rounded-full object-cover ring-1 ring-white/10 transition duration-500 group-hover:rotate-[-8deg] sm:h-10 sm:w-10" />
            {festive && <SantaHat />}
          </span>
          <div className={user ? 'hidden min-[440px]:block lg:hidden xl:block' : undefined}>
            <div className="font-display text-2xl uppercase leading-none text-white sm:text-3xl">SpeedShift</div>
            <div className="text-[10px] uppercase tracking-[0.32em] text-stone">{isRentalPage ? t('Location') : 'Marketplace'}</div>
          </div>
        </Link>
        {showFestive && <SantaRider />}

        <div className="admin-header__desktop hidden min-w-0 flex-1 items-center gap-3 lg:flex">
          <nav aria-label="Navigation principale" className="header-nav ml-2 flex min-w-0 items-center gap-0.5 rounded-full border border-white/10 bg-white/5 p-1 xl:ml-4">
            {desktopNav.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => `press relative whitespace-nowrap rounded-full px-3.5 py-2 text-sm transition-colors ${isActive ? 'text-white' : 'text-stone hover:text-white'}`}>
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="header-nav-pill" className="absolute inset-0 rounded-full bg-ember shadow-[0_6px_18px_-6px_rgb(var(--accent-rgb)/0.7)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                    <span className="relative">{t(item.label)}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {user ? (
              <>
                <div className="flex items-center gap-1.5" role="group" aria-label={t('Navigation rapide')}>
                  <HeaderIconLink to="/favorites" icon={Heart} label={t('Favoris')} />
                  <HeaderIconLink to="/messages" icon={MessageCircle} label={t('Messages')} badge={unreadCount} onClick={enableMessageNotifications} />
                  <NotificationLink />
                  {compareCount > 0 && <HeaderIconLink to="/compare" icon={GitCompareArrows} label={t('Comparateur')} badge={compareCount} neutralBadge />}
                  {user.role === 'ADMIN' && <HeaderIconLink to="/admin" icon={ShieldCheck} label={t('Administration')} shortLabel={t('Admin')} />}
                </div>
                <span aria-hidden="true" className="header-divider mx-1 h-6 w-px bg-white/10" />
                <Link to="/sell" className="btn-accent press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold">
                  <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
                  <span className="xl:hidden">{t('Publier')}</span>
                  <span className="hidden xl:inline">{t('Poster une annonce')}</span>
                </Link>
                <AccountMenu name={user.firstName} email={user.email} theme={theme} onToggleTheme={onToggleTheme} onLogout={logout} />
              </>
            ) : (
              <>
                <LanguageSwitcher />
                <ThemeButton theme={theme} onToggleTheme={onToggleTheme} />
                <Link to="/sell" className="press inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white hover:bg-white/10"><Plus size={16} aria-hidden="true" />{t('Vendre')}</Link>
                <Link to="/login" className="btn-accent press rounded-full px-4 py-2 text-sm font-semibold">{t('Connexion')}</Link>
              </>
            )}
          </div>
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
      {showFestive && <ChristmasLights />}
    </header>
  );
}

function ThemeButton({ theme, onToggleTheme }: { theme: 'dark' | 'light'; onToggleTheme: () => void }) {
  return (
    <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'} className="press rounded-full border border-white/10 bg-white/5 p-2 text-stone hover:text-white">
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

function HeaderIconLink({ to, icon: Icon, label, shortLabel, badge = 0, neutralBadge, onClick }: { to: string; icon: LucideIcon; label: string; shortLabel?: string; badge?: number; neutralBadge?: boolean; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      title={label}
      aria-label={badge ? `${label} (${badge})` : label}
      className={({ isActive }) => `header-icon press relative inline-flex h-9 items-center gap-1.5 rounded-full border transition-colors ${shortLabel ? 'px-2.5' : 'w-9 justify-center'} ${isActive ? 'is-active border-ember/50 bg-ember/15 text-ember' : 'border-white/10 text-stone hover:bg-white/5 hover:text-white'}`}
    >
      <Icon size={18} aria-hidden="true" />
      {shortLabel && <span className="hidden text-[13px] font-medium xl:inline">{shortLabel}</span>}
      {badge > 0 && (
        <span aria-hidden="true" className={`absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold leading-none ${neutralBadge ? 'bg-white text-carbon' : 'bg-ember text-white'}`}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  );
}

function AccountMenu({ name, email, theme, onToggleTheme, onLogout }: { name?: string; email?: string; theme: 'dark' | 'light'; onToggleTheme: () => void; onLogout: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const initial = name?.charAt(0) || email?.charAt(0) || '?';
  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-stone transition-colors hover:bg-white/5 hover:text-white';
  const Item = ({ children, ...rest }: { children: ReactNode; to: string }) => <Link role="menuitem" className={row} {...rest}>{children}</Link>;

  return (
    <div ref={rootRef} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} aria-label={`${t('Mon compte')} (${name ?? ''})`}
        className={`press flex items-center gap-1.5 rounded-full border p-1 pr-2 text-sm text-white transition-colors border-white/10 ${open ? 'bg-white/5' : 'hover:bg-white/5'}`}>
        <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-ember/15 text-xs font-semibold uppercase text-ember">{initial}</span>
        <span className="hidden max-w-[9rem] truncate 2xl:inline">{name}</span>
        <ChevronDown size={14} aria-hidden="true" className={`text-stone transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="header-menu absolute right-0 top-[calc(100%+10px)] z-50 w-72 origin-top-right rounded-2xl border border-white/10 bg-carbon p-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)]">
            <div className="flex items-center gap-3 px-3 pb-3 pt-2">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember/15 text-base font-semibold uppercase text-ember">{initial}</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">{name}</div>
                {email && <div className="truncate text-xs text-stone">{email}</div>}
              </div>
            </div>
            <div className="my-1 h-px bg-white/10" />
            <Item to="/account"><UserRound size={17} aria-hidden="true" />{t('Mon compte')}</Item>
            <div className="my-1 h-px bg-white/10" />
            <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-stone">
              <span>{t('Langue')}</span>
              <LanguageSwitcher />
            </div>
            <button type="button" role="menuitem" onClick={onToggleTheme} className={row}>
              {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
              {theme === 'dark' ? t('Mode clair') : t('Mode sombre')}
            </button>
            <div className="my-1 h-px bg-white/10" />
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className={`${row} hover:!text-red-400`}>
              <LogOut size={17} aria-hidden="true" />{t('Déconnexion')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
