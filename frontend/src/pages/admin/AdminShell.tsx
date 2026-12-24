import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, ArrowLeft, BarChart3, Building2, ChevronDown, Crown, Eye, Flag, LayoutDashboard, Megaphone, Menu, MoreHorizontal, ScrollText, Search, TrendingUp, Users, X, type LucideIcon } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';

/*
 * Ossature de l'administration : en-tête compact + tiroir + barre basse sur mobile,
 * menu latéral sur grand écran. Purement visuel : la section active reste pilotée par AdminPage.
 */

export type AdminSection = 'stats' | 'users' | 'agencies' | 'listings' | 'subscriptions' | 'views' | 'visits' | 'reports' | 'analytics' | 'google' | 'audit';

type Icon = LucideIcon;
type SectionInfo = { id: AdminSection; label: string; short: string; icon: Icon };

export const ADMIN_SECTIONS: Record<AdminSection, SectionInfo> = {
  stats: { id: 'stats', label: 'Dashboard', short: 'Dashboard', icon: LayoutDashboard },
  analytics: { id: 'analytics', label: 'Analyses', short: 'Analyses', icon: TrendingUp },
  google: { id: 'google', label: 'Google Analytics', short: 'Google Analytics', icon: BarChart3 },
  listings: { id: 'listings', label: 'Annonces', short: 'Annonces', icon: Megaphone },
  agencies: { id: 'agencies', label: 'Agences', short: 'Agences', icon: Building2 },
  views: { id: 'views', label: 'Consultations', short: 'Consultations', icon: Eye },
  users: { id: 'users', label: 'Utilisateurs', short: 'Utilisateurs', icon: Users },
  subscriptions: { id: 'subscriptions', label: 'Abonnements & Boosts', short: 'Abonnements', icon: Crown },
  visits: { id: 'visits', label: 'Visiteurs', short: 'Visiteurs', icon: Activity },
  reports: { id: 'reports', label: 'Signalements', short: 'Signalements', icon: Flag },
  audit: { id: 'audit', label: "Journal d'audit", short: 'Audit', icon: ScrollText }
};

export const ADMIN_GROUPS: { title: string; items: AdminSection[] }[] = [
  { title: "Vue d'ensemble", items: ['stats', 'analytics', 'google'] },
  { title: 'Marketplace', items: ['listings', 'agencies', 'views'] },
  { title: 'Utilisateurs & Revenus', items: ['users', 'subscriptions', 'visits'] },
  { title: 'Modération & Système', items: ['reports', 'audit'] }
];

const BOTTOM_ITEMS: AdminSection[] = ['stats', 'listings', 'users', 'reports'];
const ease = [0.22, 1, 0.36, 1] as const;

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className="admin-badge" aria-label={`${count} en attente`}>{count > 99 ? '99+' : count}</span>;
}

function NavList({ section, onSelect, badges, layoutId }: { section: AdminSection; onSelect: (next: AdminSection) => void; badges: Partial<Record<AdminSection, number>>; layoutId: string }) {
  return (
    <div className="space-y-5">
      {ADMIN_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="admin-nav__group">{group.title}</p>
          <ul className="mt-1.5 space-y-0.5">
            {group.items.map((id) => {
              const { label, icon: ItemIcon } = ADMIN_SECTIONS[id];
              const active = section === id;
              return (
                <li key={id}>
                  <button type="button" aria-current={active ? 'page' : undefined} onClick={() => onSelect(id)} className={`admin-nav__item${active ? ' is-active' : ''}`}>
                    {active && <motion.span layoutId={layoutId} className="admin-nav__pill" transition={{ type: 'spring', stiffness: 460, damping: 38 }} />}
                    <ItemIcon size={17} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <Badge count={badges[id] ?? 0} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Menu latéral fixe (grand écran). */
export function AdminSidebar({ section, onSelect, badges }: { section: AdminSection; onSelect: (next: AdminSection) => void; badges: Partial<Record<AdminSection, number>> }) {
  return (
    <aside className="admin-sidebar" aria-label="Sections de l'administration">
      <div className="admin-sidebar__inner">
        <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-ember">Administration</p>
        <NavList section={section} onSelect={onSelect} badges={badges} layoutId="admin-sidebar-pill" />
      </div>
    </aside>
  );
}

/** En-tête compact (mobile et tablette). */
export function AdminTopBar({ section, onMenu, children }: { section: AdminSection; onMenu: () => void; children?: ReactNode }) {
  return (
    <header className="admin-topbar">
      <button type="button" onClick={onMenu} className="admin-icon-button" aria-label="Ouvrir le menu de l'administration"><Menu size={20} aria-hidden="true" /></button>
      <AnimatePresence mode="wait" initial={false}>
        <motion.h1 key={section} className="admin-topbar__title" initial={{ opacity: 0, y: 6, rotateX: -50 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -6, rotateX: 50 }} transition={{ duration: 0.22, ease }}>
          {ADMIN_SECTIONS[section].short}
        </motion.h1>
      </AnimatePresence>
      <div className="ml-auto flex shrink-0 items-center">{children}</div>
    </header>
  );
}

/** Tiroir latéral regroupant toutes les sections. */
export function AdminDrawer({ open, section, onSelect, onClose, badges }: { open: boolean; section: AdminSection; onSelect: (next: AdminSection) => void; onClose: () => void; badges: Partial<Record<AdminSection, number>> }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="admin-drawer" role="dialog" aria-modal="true" aria-label="Menu de l'administration">
          <motion.div className="admin-drawer__backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} />
          <motion.nav
            className="admin-drawer__panel"
            initial={{ x: '-100%', rotateY: 14, opacity: 0.6 }}
            animate={{ x: 0, rotateY: 0, opacity: 1 }}
            exit={{ x: '-100%', rotateY: 14, opacity: 0.6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            style={{ transformPerspective: 1200, transformOrigin: 'left center' }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.4, right: 0 }}
            onDragEnd={(_, info) => { if (info.offset.x < -80 || info.velocity.x < -400) onClose(); }}
          >
            <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-[calc(12px+env(safe-area-inset-top,0px))]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ember">SpeedShift</p>
                <p className="font-display text-2xl uppercase leading-none text-white">Administration</p>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} className="admin-icon-button" aria-label="Fermer le menu"><X size={20} aria-hidden="true" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <NavList section={section} onSelect={(next) => { onSelect(next); onClose(); }} badges={badges} layoutId="admin-drawer-pill" />
            </div>
            <div className="border-t px-3 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] admin-drawer__footer">
              <Link to="/catalog" className="admin-nav__item"><ArrowLeft size={17} aria-hidden="true" /> Retour au site</Link>
            </div>
          </motion.nav>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/** Barre basse : 4 raccourcis + « Plus » qui ouvre le tiroir. */
export function AdminBottomBar({ section, onSelect, onMore, badges }: { section: AdminSection; onSelect: (next: AdminSection) => void; onMore: () => void; badges: Partial<Record<AdminSection, number>> }) {
  const moreActive = !BOTTOM_ITEMS.includes(section);
  const indicator = <motion.span layoutId="admin-bottom-indicator" className="admin-bottombar__indicator" transition={{ type: 'spring', stiffness: 520, damping: 38 }} aria-hidden="true" />;
  return (
    <nav className="admin-bottombar" aria-label="Raccourcis de l'administration">
      {BOTTOM_ITEMS.map((id) => {
        const { short, icon: ItemIcon } = ADMIN_SECTIONS[id];
        const active = section === id;
        return (
          <button key={id} type="button" onClick={() => onSelect(id)} aria-current={active ? 'page' : undefined} className={`admin-bottombar__item${active ? ' is-active' : ''}`}>
            {active && indicator}
            <span className="relative">
              <ItemIcon size={20} strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
              {(badges[id] ?? 0) > 0 && <span className="admin-bottombar__dot" aria-hidden="true" />}
            </span>
            <span className="relative">{id === 'stats' ? 'Accueil' : short}</span>
          </button>
        );
      })}
      <button type="button" onClick={onMore} className={`admin-bottombar__item${moreActive ? ' is-active' : ''}`} aria-label={moreActive ? `Plus de sections (actuellement : ${ADMIN_SECTIONS[section].label})` : 'Plus de sections'}>
        {moreActive && indicator}
        <MoreHorizontal size={20} aria-hidden="true" className="relative" />
        <span className="relative">Plus</span>
      </button>
    </nav>
  );
}

/** Transition entre sections : fondu + 4 px, avec une légère profondeur. */
export function AdminView({ id, children }: { id: string; children: ReactNode }) {
  // Entrée seulement : une sortie animée (mode « wait ») peut rester bloquée et laisser l'écran vide.
  return (
    <motion.div key={id} initial={{ opacity: 0, y: 4, rotateX: 1.5 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} style={{ transformPerspective: 1400, transformOrigin: 'top center' }}>
      {children}
    </motion.div>
  );
}

/** Carte qui « se redresse » en 3D quand elle entre à l'écran. */
export function AdminCard({ title, subtitle, action, children, className = '', as = 'h2' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string; as?: 'h2' | 'h3' }) {
  const Heading = as;
  return (
    <motion.article
      className={`admin-card ${className}`}
      initial={{ opacity: 0, y: 18, rotateX: -8 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.55, ease }}
      style={{ transformPerspective: 1100, transformOrigin: 'center top' }}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Heading className="admin-card__title">{title}</Heading>
          {subtitle && <p className="admin-card__subtitle">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </motion.article>
  );
}

function useIsMobile() {
  const query = '(max-width: 639px)';
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return mobile;
}

export type ExportItem = { label: string; hint?: string; icon: Icon; onSelect: () => void; tone?: 'danger'; disabled?: boolean };

/** Un seul bouton « Exporter » : menu déroulant sur ordinateur, panneau du bas sur téléphone. */
export function ExportMenu({ items, label = 'Exporter', icon: TriggerIcon, compact = false }: { items: ExportItem[]; label?: string; icon?: Icon; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const onDown = (event: MouseEvent) => { if (!mobile && rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onDown); };
  }, [open, mobile]);

  const list = (
    <ul className="space-y-1" role="menu">
      {items.map(({ label: itemLabel, hint, icon: ItemIcon, onSelect, tone, disabled }) => (
        <li key={itemLabel} role="none">
          <button type="button" role="menuitem" disabled={disabled} className={`admin-menu__item${tone === 'danger' ? ' is-danger' : ''}`} onClick={() => { setOpen(false); onSelect(); }}>
            <span className="admin-menu__icon"><ItemIcon size={16} aria-hidden="true" /></span>
            <span className="min-w-0 text-left"><span className="block">{itemLabel}</span>{hint && <span className="block text-xs text-stone/70">{hint}</span>}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div ref={rootRef} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={compact ? label : undefined} onClick={() => setOpen((value) => !value)} className={compact ? 'admin-icon-button admin-icon-button--outlined' : 'admin-button'}>
        {TriggerIcon && <TriggerIcon size={compact ? 18 : 14} aria-hidden="true" />}
        {!compact && label}{!compact && <ChevronDown size={14} aria-hidden="true" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />}
      </button>
      <AnimatePresence>
        {open && !mobile && (
          <motion.div className="admin-menu" initial={{ opacity: 0, y: -6, rotateX: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }} exit={{ opacity: 0, y: -6, rotateX: -10, scale: 0.97 }} transition={{ duration: 0.18, ease: 'easeOut' }} style={{ transformPerspective: 800, transformOrigin: 'top right' }}>
            {list}
          </motion.div>
        )}
      </AnimatePresence>
      {createPortal(<AnimatePresence>
        {open && mobile && (
          <div className="admin-sheet" role="dialog" aria-modal="true" aria-label={label}>
            <motion.div className="admin-drawer__backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} />
            <motion.div className="admin-sheet__panel" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.2, ease: 'easeOut' }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.5 }} onDragEnd={(_, info) => { if (info.offset.y > 70) setOpen(false); }}>
              <span className="admin-sheet__grip" aria-hidden="true" />
              <p className="mb-3 px-1 text-sm font-semibold text-white">{label}</p>
              {list}
            </motion.div>
          </div>
        )}
      </AnimatePresence>, document.body)}
    </div>
  );
}

export type PeriodChoice<T extends string> = { value: T; label: string; short: string };

/** Sélecteur de période compact pour l'en-tête mobile : 7 j / 30 j / 90 j + « … » pour le reste. */
export function CompactPeriod<T extends string>({ value, quick, more, onChange }: { value: T; quick: PeriodChoice<T>[]; more: PeriodChoice<T>[]; onChange: (value: T) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = more.find((item) => item.value === value);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent | TouchEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('touchstart', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('touchstart', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={rootRef} className="relative">
      <div className="admin-pills" role="group" aria-label="Période">
        {quick.map((item) => (
          <button key={item.value} type="button" aria-pressed={value === item.value} aria-label={item.label} onClick={() => onChange(item.value)}>
            {value === item.value && <motion.span layoutId="admin-compact-period" className="admin-pills__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
            <span className="relative">{item.short}</span>
          </button>
        ))}
        <button type="button" aria-pressed={Boolean(current)} aria-haspopup="menu" aria-expanded={open} aria-label="Autres périodes" onClick={() => setOpen((state) => !state)}>
          {current && <motion.span layoutId="admin-compact-period" className="admin-pills__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
          <span className="relative">{current ? current.short : <MoreHorizontal size={15} aria-hidden="true" />}</span>
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="admin-menu" role="menu" initial={{ opacity: 0, y: -6, rotateX: -14, scale: 0.97 }} animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.18, ease: 'easeOut' }} style={{ transformPerspective: 800, transformOrigin: 'top right' }}>
            {more.map((item) => (
              <button key={item.value} type="button" role="menuitemradio" aria-checked={value === item.value} className={`admin-menu__item${value === item.value ? ' is-active' : ''}`} onClick={() => { onChange(item.value); setOpen(false); }}>{item.label}</button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Briques communes aux onglets
 * ------------------------------------------------------------------ */

/** En-tête d'onglet : titre, phrase d'aide, et à droite une recherche ou des actions. */
export function AdminSectionHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <motion.header className="admin-section-header" initial={{ opacity: 0, y: 10, rotateX: -10 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.45, ease }} style={{ transformPerspective: 1000, transformOrigin: 'center top' }}>
      <div className="min-w-0">
        <h2 className="admin-section-header__title">{title}</h2>
        {description && <p className="admin-section-header__text">{description}</p>}
      </div>
      {children && <div className="admin-section-header__side">{children}</div>}
    </motion.header>
  );
}

/** Champ de recherche avec icône et bouton d'effacement. */
export function AdminSearch({ value, onChange, placeholder, label, inputRef }: { value: string; onChange: (value: string) => void; placeholder: string; label: string; inputRef?: Ref<HTMLInputElement> }) {
  return (
    <div className="admin-search">
      <Search size={16} aria-hidden="true" className="admin-search__icon" />
      <input ref={inputRef} type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={label} />
      {value && <button type="button" onClick={() => onChange('')} aria-label="Effacer la recherche"><X size={15} aria-hidden="true" /></button>}
    </div>
  );
}

/** Filtres en pastilles défilantes, avec compteur et indicateur animé. */
export function AdminFilters<T extends string>({ id, value, options, onChange, label }: { id: string; value: T; options: { value: T; label: string; count?: number }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="admin-filters" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {value === option.value && <motion.span layoutId={`filter-${id}`} className="admin-filters__pill" transition={{ type: 'spring', stiffness: 460, damping: 36 }} />}
          <span className="relative">{option.label}</span>
          {option.count !== undefined && <span className="admin-filters__count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export type ChipTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';
/** Pastille d'état : toujours un libellé, jamais la couleur seule. */
export function StatusChip({ tone = 'neutral', children }: { tone?: ChipTone; children: ReactNode }) {
  return <span className={`admin-chip admin-chip--${tone}`}>{children}</span>;
}

/** Liste dont les éléments apparaissent en cascade, avec une légère bascule 3D. */
export function AdminList({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.ul className={`admin-list ${className}`} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.035 } } }}>
      {children}
    </motion.ul>
  );
}
export function AdminListItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.li layout="position" className={`admin-item ${className}`}
      variants={{ hidden: { opacity: 0, y: 12, rotateX: -12 }, show: { opacity: 1, y: 0, rotateX: 0, transition: { duration: 0.4, ease } } }}
      style={{ transformPerspective: 900, transformOrigin: 'center top' }}>
      {children}
    </motion.li>
  );
}

/** Affichage progressif des longues listes (fluide sur téléphone). */
export function useShowMore<T>(items: T[], step = 30, resetKey: unknown = null, storageKey?: string) {
  // Avec storageKey, le nombre affiché est gardé pour l'onglet : au retour, la liste a la même longueur
  // et la position de défilement peut être remise.
  const fullKey = storageKey ? `speedshift-more:${storageKey}:${String(resetKey)}` : null;
  const read = () => {
    if (!fullKey) return step;
    try { return Math.max(step, Number(sessionStorage.getItem(fullKey)) || 0); } catch { return step; }
  };
  const [count, setCount] = useState(read);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setCount(read()), [resetKey, step, fullKey]);
  const more = () => setCount((value) => {
    const next = value + step;
    if (fullKey) { try { sessionStorage.setItem(fullKey, String(next)); } catch { /* ignoré */ } }
    return next;
  });
  return { visible: items.slice(0, count), rest: Math.max(0, items.length - count), more, total: items.length };
}
export function ShowMoreButton({ rest, onClick, step = 30 }: { rest: number; onClick: () => void; step?: number }) {
  if (rest <= 0) return null;
  return <button type="button" onClick={onClick} className="admin-button mx-auto mt-2 flex">Afficher {Math.min(step, rest)} de plus <span className="text-stone/70">({rest} restant{rest > 1 ? 's' : ''})</span></button>;
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return <p className="admin-empty">{children}</p>;
}

/** Initiales sur fond teinté, pour reconnaître un compte d'un coup d'œil. */
export function Avatar({ first, last, tone = 'accent' }: { first?: string | null; last?: string | null; tone?: 'accent' | 'neutral' }) {
  return <span aria-hidden="true" className={`admin-avatar${tone === 'neutral' ? ' admin-avatar--neutral' : ''}`}>{(first?.charAt(0) ?? '') + (last?.charAt(0) ?? '') || '?'}</span>;
}
