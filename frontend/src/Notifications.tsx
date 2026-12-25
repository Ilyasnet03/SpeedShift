import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { animate, AnimatePresence, LayoutGroup, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'framer-motion';
import { AlarmClock, BadgeCheck, Bell, BellOff, BellRing, TrendingDown, Check, CheckCheck, CircleAlert, Crown, FilePen, Megaphone, MessageCircle, RefreshCw, Trash2, type LucideIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { deleteNotification, getNotificationCount, getNotifications, markAllNotificationsRead, markNotificationRead, type AppNotification } from './services/api';
import { useAuthStore } from './store/authStore';
import { useT } from './lib/i18n';
import { timeAgo } from './lib/listingUtils';

const EASE = [0.22, 1, 0.36, 1] as const;

export function NotificationLink() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const count = useQuery({
    queryKey: ['notification-count', user?.email],
    queryFn: getNotificationCount,
    enabled: Boolean(user),
    refetchInterval: 30000
  });
  if (!user) return null;
  const unread = count.data?.unreadCount ?? 0;
  return (
    <Link to="/notifications" aria-label={unread ? `${t('Notifications')} (${unread})` : t('Notifications')} title={t('Notifications')} className="press relative rounded-full border border-white/10 p-2 text-stone hover:text-white">
      <motion.span key={unread} className="block" initial={unread ? { rotate: 0 } : false} animate={unread ? { rotate: [0, -16, 13, -8, 5, 0] } : undefined} transition={{ duration: 0.65 }} style={{ transformOrigin: '50% 15%' }}>
        <Bell size={18} aria-hidden="true" />
      </motion.span>
      <AnimatePresence>
        {unread > 0 && (
          <motion.span key="badge" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }}
            className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ember px-1 text-[10px] font-bold leading-none text-white">
            {unread > 99 ? '99+' : unread}
          </motion.span>
        )}
      </AnimatePresence>
      {count.isError && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-400" />}
    </Link>
  );
}

const TYPE_STYLE: Record<string, { Icon: LucideIcon; tone: string }> = {
  NEW_MESSAGE: { Icon: MessageCircle, tone: 'blue' },
  LISTING_EXPIRED: { Icon: CircleAlert, tone: 'red' },
  LISTING_RENEWED: { Icon: RefreshCw, tone: 'green' },
  LISTING_SOLD: { Icon: BadgeCheck, tone: 'green' },
  SUBSCRIPTION_EXPIRED: { Icon: CircleAlert, tone: 'red' },
  SUBSCRIPTION_EXPIRING: { Icon: AlarmClock, tone: 'amber' },
  SUBSCRIPTION_PROMOTION: { Icon: Crown, tone: 'amber' },
  SYSTEM_ANNOUNCEMENT: { Icon: Megaphone, tone: 'neutral' },
  DRAFT_REMINDER: { Icon: FilePen, tone: 'amber' },
  PRICE_DROP: { Icon: TrendingDown, tone: 'green' },
  SAVED_SEARCH_MATCH: { Icon: BellRing, tone: 'blue' }
};

function groupOf(value: string) {
  const date = new Date(value);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const time = date.getTime();
  if (time >= start) return "Aujourd'hui";
  if (time >= start - 86400000) return 'Hier';
  if (time >= start - 6 * 86400000) return 'Cette semaine';
  return 'Plus ancien';
}

const safeLink = (link: string | null) => (link && link.startsWith('/') && !link.startsWith('//') ? link : null);

const SWIPE_DISTANCE = 96;

function NotificationRow({ item, onRead, onDelete, index }: { item: AppNotification; onRead: (id: number) => void; onDelete: (id: number) => void; index: number }) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { Icon, tone } = TYPE_STYLE[item.type] ?? TYPE_STYLE.SYSTEM_ANNOUNCEMENT;
  const link = safeLink(item.link);
  const x = useMotionValue(0);
  const dragged = useRef(false);
  const binOpacity = useTransform(x, [-SWIPE_DISTANCE, -24, 0, 24, SWIPE_DISTANCE], [1, 0.35, 0, 0.35, 1]);
  const binScale = useTransform(x, [-SWIPE_DISTANCE, 0, SWIPE_DISTANCE], [1.15, 0.7, 1.15]);
  const open = () => {
    if (dragged.current) return;
    if (!item.read) onRead(item.id);
    if (link) navigate(link);
  };
  const remove = (direction: 1 | -1) => {
    if (reduceMotion) { onDelete(item.id); return; }
    void animate(x, direction * (window.innerWidth || 480), { duration: 0.2, ease: EASE }).then(() => onDelete(item.id));
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    window.setTimeout(() => { dragged.current = false; }, 0);
    const far = Math.abs(info.offset.x) > SWIPE_DISTANCE;
    const fast = Math.abs(info.velocity.x) > 650 && Math.abs(info.offset.x) > 30;
    if (far || fast) remove(info.offset.x < 0 ? -1 : 1);
    else void animate(x, 0, { type: 'spring', stiffness: 520, damping: 38 });
  };
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.32, delay: Math.min(index, 10) * 0.035, ease: EASE } }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.24, ease: EASE } }}
      className={`notif-row${item.read ? '' : ' is-unread'}${link ? ' is-link' : ''}`}
    >
      <motion.div className="notif-row__bin" style={{ opacity: binOpacity }} aria-hidden="true">
        <motion.span style={{ scale: binScale }}><Trash2 size={18} /></motion.span>
        <motion.span style={{ scale: binScale }}><Trash2 size={18} /></motion.span>
      </motion.div>
      <motion.div
        className="notif-row__slide"
        style={{ x }}
        drag={reduceMotion ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.9}
        dragMomentum={false}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={onDragEnd}
      >
        <div role={link ? 'link' : undefined} tabIndex={0} onClick={open} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }} className="notif-row__main">
          <span className={`notif-icon notif-icon--${tone}`}><Icon size={17} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <p className="notif-row__title">{item.title}</p>
              <time className="notif-row__time" dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString('fr-MA')}>{timeAgo(item.createdAt)}</time>
            </div>
            <p className="notif-row__text">{item.message}</p>
          </div>
          <AnimatePresence>
            {!item.read && <motion.span key="dot" className="notif-dot" aria-label="Non lue" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }} />}
          </AnimatePresence>
        </div>
        <div className="notif-row__actions">
          {!item.read && (
            <button type="button" className="notif-row__mark" onClick={() => onRead(item.id)} aria-label="Marquer comme lue" title="Marquer comme lue">
              <Check size={15} />
            </button>
          )}
          <button type="button" className="notif-row__mark notif-row__delete" onClick={() => remove(-1)} aria-label="Supprimer la notification" title="Supprimer">
            <Trash2 size={15} />
          </button>
        </div>
      </motion.div>
    </motion.li>
  );
}

export function NotificationsPage() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const client = useQueryClient();
  const key = ['notifications', user?.email];
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const query = useQuery({ queryKey: key, queryFn: getNotifications });
  const refreshCount = () => client.invalidateQueries({ queryKey: ['notification-count', user?.email] });
  const setRead = (ids: number[] | 'all') => client.setQueryData<AppNotification[]>(key, (items) => items?.map((item) => (ids === 'all' || ids.includes(item.id) ? { ...item, read: true } : item)));
  const mark = useMutation({
    mutationFn: markNotificationRead,
    onMutate: (id) => setRead([id]),
    onError: () => void query.refetch(),
    onSettled: refreshCount
  });
  const remove = useMutation({
    mutationFn: deleteNotification,
    onMutate: (id) => client.setQueryData<AppNotification[]>(key, (items) => items?.filter((item) => item.id !== id)),
    onError: () => void query.refetch(),
    onSettled: refreshCount
  });
  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onMutate: () => setRead('all'),
    onError: () => void query.refetch(),
    onSettled: refreshCount
  });

  const items = query.data ?? [];
  const unreadCount = items.filter((item) => !item.read).length;
  const visible = filter === 'unread' ? items.filter((item) => !item.read) : items;
  const groups = useMemo(() => {
    const map = new Map<string, AppNotification[]>();
    for (const item of visible) {
      const label = groupOf(item.createdAt);
      map.set(label, [...(map.get(label) ?? []), item]);
    }
    return [...map.entries()];
  }, [visible]);

  let rowIndex = 0;
  return (
    <section className="notif-page mx-auto max-w-2xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="notif-page__title">{t('Notifications')}</h1>
          <p className="mt-1 text-sm text-stone">{unreadCount ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Vous êtes à jour'}</p>
        </div>
        <button type="button" disabled={!unreadCount || markAll.isPending} onClick={() => markAll.mutate()} className="notif-mark-all">
          <CheckCheck size={16} aria-hidden="true" /> {t('Tout marquer comme lu')}
        </button>
      </header>

      <LayoutGroup id="notif-filter">
        <div className="notif-tabs" role="tablist" aria-label="Filtrer les notifications">
          {([['all', 'Toutes', items.length], ['unread', 'Non lues', unreadCount]] as const).map(([value, label, count]) => (
            <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)}>
              {filter === value && <motion.span layoutId="notif-tab-pill" className="notif-tabs__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="relative">{label}</span>
              {count > 0 && <span className="notif-tabs__count relative">{count}</span>}
            </button>
          ))}
        </div>
      </LayoutGroup>

      {(mark.isError || markAll.isError || remove.isError) && <p role="alert" className="mt-3 text-sm text-red-400">{t('Action impossible. Réessayez.')}</p>}

      {query.isLoading ? (
        <div className="notif-skeleton" role="status" aria-label="Chargement">{[0, 1, 2, 3].map((item) => <div key={item}><span /><p><i /><i /></p></div>)}</div>
      ) : query.isError ? (
        <p role="alert" className="mt-6 text-sm text-stone">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void query.refetch()}>{t('Réessayer')}</button></p>
      ) : visible.length === 0 ? (
        <motion.div className="notif-empty" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
          <span>{filter === 'unread' ? <CheckCheck size={20} /> : <BellOff size={20} />}</span>
          <p className="font-semibold text-white">{filter === 'unread' ? 'Tout est lu' : t('Aucune notification pour le moment.')}</p>
          <p>{filter === 'unread' ? 'Les nouvelles alertes apparaîtront ici.' : 'Annonces, abonnements et nouveautés : tout arrivera ici.'}</p>
        </motion.div>
      ) : (
        <div className="mt-4 space-y-6">
          <p className="notif-hint">Glissez une notification vers la gauche ou la droite pour la supprimer.</p>
          <AnimatePresence initial={false}>
            {groups.map(([label, entries]) => (
              <motion.section key={label} layout="position" exit={{ opacity: 0 }} aria-label={label}>
                <h2 className="notif-group">{label}</h2>
                <ul className="notif-list">
                  <AnimatePresence>
                    {entries.map((item) => <NotificationRow key={item.id} item={item} index={rowIndex++} onRead={(id) => mark.mutate(id)} onDelete={(id) => remove.mutate(id)} />)}
                  </AnimatePresence>
                </ul>
              </motion.section>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
