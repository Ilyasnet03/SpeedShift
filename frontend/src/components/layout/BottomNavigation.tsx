import { CarFront, Home, MessageSquare, Plus, Search, UserRound } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useT } from '../../lib/i18n';
import { useUnreadCount } from '../../features';
import { enableMessageNotifications } from '../../lib/push';
import { revealSearch } from '../../lib/searchFocus';

export function BottomNavigation() {
  const user = useAuthStore((state) => state.user);
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const location = useLocation();
  const t = useT();
  const isSearching = location.pathname === '/catalog' && new URLSearchParams(location.search).has('search');
  const searchParams = new URLSearchParams(location.pathname === '/catalog' ? location.search : '');
  searchParams.set('search', '1');
  const searchTo = `/catalog?${searchParams.toString()}`;
  const items = [
    { label: 'Accueil', to: '/catalog', icon: Home, active: (location.pathname === '/catalog' && !isSearching) || location.pathname === '/accueil' },
    { label: 'Recherche', to: searchTo, icon: Search, active: isSearching },
    { label: 'Location', to: '/location', icon: CarFront, active: location.pathname === '/location' || location.pathname.startsWith('/location/') },
    { label: 'Publier', to: '/sell', icon: Plus, active: location.pathname === '/sell' || /^\/listing\/[^/]+\/edit$/.test(location.pathname) },
    { label: 'Messages', to: '/messages', icon: MessageSquare, active: location.pathname === '/messages' || location.pathname.startsWith('/messages/') },
    { label: 'Compte', to: '/account', icon: UserRound, active: location.pathname === '/account' || location.pathname === '/login' }
  ];

  return (
    <nav className="bottom-navigation" aria-label={t('Navigation rapide')}>
      {items.map(({ label, to, icon: Icon, active }) => (
        <Link
          key={label}
          to={to}
          state={label === 'Recherche' ? { focusSearch: true } : undefined}
          className={`press bottom-navigation__item${active ? ' is-active' : ''}${label === 'Publier' ? ' is-publish' : ''}`}
          aria-current={active ? 'page' : undefined}
          onClick={() => {
            if (label === 'Messages' && user) void enableMessageNotifications();
            // Déjà sur le catalogue : focus immédiat (ouvre le clavier sur mobile).
            if (label === 'Recherche') revealSearch();
          }}
        >
          {active && label !== 'Publier' && <motion.span layoutId="bottom-nav-indicator" className="bottom-navigation__indicator" transition={{ type: 'spring', stiffness: 500, damping: 38 }} aria-hidden="true" />}
          <motion.span className="bottom-navigation__icon" animate={{ y: active && label !== 'Publier' ? -1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
            <Icon size={20} strokeWidth={label === 'Publier' ? 2.5 : 2} aria-hidden="true" />
            {label === 'Messages' && unread && unread.count > 0 && (
              <span className="bottom-navigation__badge">
                <span aria-hidden="true">{unread.count > 99 ? '99+' : unread.count}</span>
                <span className="sr-only">{unread.count} {t('messages non lus')}</span>
              </span>
            )}
          </motion.span>
          <span className="relative">{t(label)}</span>
        </Link>
      ))}
    </nav>
  );
}
