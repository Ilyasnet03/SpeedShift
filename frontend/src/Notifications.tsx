import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getNotificationCount, getNotifications, markAllNotificationsRead, markNotificationRead } from './services/api';
import { useAuthStore } from './store/authStore';
import { useT } from './lib/i18n';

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
  return (
    <Link to="/notifications" aria-label={t('Notifications')} title={t('Notifications')} className="relative rounded-full border border-white/10 p-2 text-stone hover:text-white">
      <Bell size={18} aria-hidden="true" />
      {count.data && count.data.unreadCount > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-ember px-1.5 text-xs font-bold text-white">{count.data.unreadCount > 99 ? '99+' : count.data.unreadCount}</span>}
      {count.isError && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-400" />}
    </Link>
  );
}

export function NotificationsPage() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['notifications', user?.email], queryFn: getNotifications });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['notifications', user?.email] }),
      client.invalidateQueries({ queryKey: ['notification-count', user?.email] })
    ]);
  };
  const mark = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
  const markAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });
  const busy = mark.isPending || markAll.isPending;

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl uppercase text-white">{t('Notifications')}</h1>
        <button type="button" disabled={busy || !query.data} onClick={() => markAll.mutate()} className="rounded-full border border-white/10 px-4 py-2 text-sm text-white disabled:opacity-50">{t('Tout marquer comme lu')}</button>
      </div>
      {(mark.isError || markAll.isError) && <p role="alert" className="text-sm text-red-400">{t('Action impossible. Réessayez.')}</p>}
      {query.isLoading ? <p>{t('Chargement en cours…')}</p> : query.isError ? (
        <p role="alert">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void query.refetch()}>{t('Réessayer')}</button></p>
      ) : !query.data?.length ? <p className="rounded-2xl border border-white/10 p-6">{t('Aucune notification pour le moment.')}</p> : (
        <ul className="space-y-3">
          {query.data.map((item) => (
            <li key={item.id} className={`rounded-2xl border p-5 ${item.read ? 'border-white/10 bg-[#121416]' : 'border-ember/60 bg-ember/10'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-white">{item.title}{!item.read && <span className="ml-2 text-xs text-ember">{t('Non lu')}</span>}</h2>
                  <p className="mt-2 text-sm text-stone">{item.message}</p>
                  <time className="mt-2 block text-xs text-stone/70" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
                </div>
                {!item.read && <button type="button" disabled={busy} onClick={() => mark.mutate(item.id)} className="text-sm text-ember underline disabled:opacity-50">{t('Marquer comme lu')}</button>}
              </div>
              {item.link?.startsWith('/') && !item.link.startsWith('//') && <Link className="mt-3 inline-block text-sm text-ember underline" to={item.link}>{t('Voir les détails')}</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
