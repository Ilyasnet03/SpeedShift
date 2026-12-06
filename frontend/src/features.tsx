import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCheck, Flag, ImageOff, Link2, MessageCircle, Search, Send, Share2, Star, Trash2 } from 'lucide-react';
import {
  assetUrl,
  deleteSellerReview,
  downloadAdminCsv,
  getAdminActivity,
  getAdminAnalytics,
  getAdminAudit,
  getAdminGoogleAnalytics,
  getAdminReports,
  getVisitorStats,
  getConversation,
  getConversations,
  getListing,
  getSellerReviews,
  getUnreadCount,
  listingShareUrl,
  recordListingEvent,
  reportListing,
  resolveAdminReport,
  saveSellerReview,
  sendMessage,
  startConversation,
  thumbUrl,
  type DayCount,
  type LabelCount,
  type ConversationSummary
} from './services/api';
import { useAuthStore } from './store/authStore';
import { MAX_COMPARE, useCompareStore } from './store/compareStore';
import { LANGS, useLangStore, useT } from './lib/i18n';
import { LoadingError, LoadingIndicator } from './LoadingIndicator';
import { LoadingImage } from './LoadingImage';

const card = 'rounded-3xl border border-white/10 bg-[#121416] p-5';
const input = 'w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-ember';
const primaryBtn = 'rounded-full bg-ember px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50';
const ghostBtn = 'rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-stone hover:text-white';

const firstImage = (value?: string | null) => {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length) return String(parsed[0]);
  } catch {
    // valeur simple
  }
  return value;
};

const formatMoney = (value: number | string) =>
  `${new Intl.NumberFormat('fr-FR').format(Number(value))} MAD`;

const localDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatAnalyticsDuration = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min ${total % 60} s`;
};

export function LanguageSwitcher() {
  const { lang, setLang } = useLangStore();
  return (
    <div className="flex items-center rounded-full border border-white/10 bg-white/5 p-0.5" role="group" aria-label="Langue">
      {LANGS.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => setLang(item.code)}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${lang === item.code ? 'bg-ember text-white' : 'text-stone hover:text-white'}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function useDocumentDirection() {
  const lang = useLangStore((state) => state.lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121416] p-6" onClick={(event) => event.stopPropagation()}>
        <h3 className="text-2xl uppercase text-white">{title}</h3>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function ShareButtons({ listingId, title }: { listingId: number; title: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const url = listingShareUrl(listingId);
  const text = `${title} - SpeedShift`;

  const track = () => recordListingEvent(listingId, 'SHARE');
  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: text, url });
        track();
      } catch {
        // partage annulé
      }
    }
  };
  const copy = async () => {
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    track();
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1 text-sm text-stone"><Share2 size={16} /> {t('Partager')}</span>
      {typeof navigator.share === 'function' && (
        <button type="button" onClick={nativeShare} className={ghostBtn}>{t('Partager')}</button>
      )}
      <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer" onClick={track} className={ghostBtn}>WhatsApp</a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" onClick={track} className={ghostBtn}>Facebook</a>
      <button type="button" onClick={copy} className={ghostBtn}>
        {copied ? <span className="flex items-center gap-1"><Check size={14} /> {t('Lien copié')}</span> : <span className="flex items-center gap-1"><Link2 size={14} /> {t('Copier le lien')}</span>}
      </button>
    </div>
  );
}

const REPORT_REASONS: [string, string][] = [
  ['SCAM', 'Arnaque'],
  ['FAKE', 'Fausse annonce'],
  ['INAPPROPRIATE', 'Contenu inapproprié'],
  ['DUPLICATE', 'Doublon'],
  ['SOLD', 'Déjà vendu'],
  ['OTHER', 'Autre']
];

export function ReportButton({ listingId }: { listingId: number }) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('SCAM');
  const [details, setDetails] = useState('');
  const mutation = useMutation({ mutationFn: () => reportListing(listingId, reason, details) });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!mutation.isPending) mutation.mutate();
  };

  return (
    <>
      <button type="button" onClick={() => (user ? setOpen(true) : navigate('/login', { state: { from: `/listing/${listingId}` } }))} className="flex items-center gap-1 text-sm text-stone hover:text-white">
        <Flag size={14} /> {t('Signaler')}
      </button>
      {open && (
        <Modal title={t('Signaler cette annonce')} onClose={() => setOpen(false)}>
          {mutation.isSuccess ? (
            <div className="space-y-4">
              <p className="text-sm text-emerald-300">{t('Signalement envoyé, merci.')}</p>
              <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>OK</button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <select value={reason} onChange={(event) => setReason(event.target.value)} className={input}>
                {REPORT_REASONS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1000} rows={3} placeholder={t('Détails (optionnel)')} className={input} />
              {mutation.isError && <p className="text-sm text-red-300">Erreur</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={mutation.isPending} className={primaryBtn}>{t('Envoyer le signalement')}</button>
                <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>{t('Annuler')}</button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}

function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((index) => (
        <button key={index} type="button" disabled={!onChange} onClick={() => onChange?.(index)} aria-label={`${index}/5`} className="disabled:cursor-default">
          <Star size={onChange ? 22 : 16} className={index <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-stone/40'} />
        </button>
      ))}
    </span>
  );
}

export function SellerReviews({ sellerId }: { sellerId: number }) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['seller-reviews', sellerId, user?.email], queryFn: () => getSellerReviews(sellerId) });
  const refresh = (response: unknown) => queryClient.setQueryData(['seller-reviews', sellerId, user?.email], response);
  const save = useMutation({ mutationFn: () => saveSellerReview(sellerId, rating, comment), onSuccess: (response) => { refresh(response); setComment(''); } });
  const remove = useMutation({ mutationFn: () => deleteSellerReview(sellerId), onSuccess: refresh });

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl uppercase text-white">{t('Avis sur le vendeur')}</h3>
        {data?.average != null && (
          <div className="flex items-center gap-2 text-sm text-white"><Stars value={data.average} /> {data.average.toFixed(1)} ({data.count})</div>
        )}
      </div>
      <div className="mt-4 space-y-3">
        {isLoading && <LoadingIndicator />}
        {isError && !data && <LoadingError onRetry={() => void refetch()} />}
        {remove.isError && <p role="alert" className="text-sm text-red-300">Erreur</p>}
        {data && data.reviews.length === 0 && <p className="text-sm text-stone">{t('Aucun avis pour le moment.')}</p>}
        {data?.reviews.map((review) => (
          <div key={review.id} className="rounded-2xl border border-white/10 bg-black/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-white">{review.reviewerName}</span>
              <Stars value={review.rating} />
            </div>
            {review.comment && <p className="mt-1 text-sm text-stone">{review.comment}</p>}
            {review.mine && (
              <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="mt-2 flex items-center gap-1 text-xs text-red-300">
                <Trash2 size={12} /> {t('Supprimer mon avis')}
              </button>
            )}
          </div>
        ))}
      </div>
      {user ? (
        <form onSubmit={(event) => { event.preventDefault(); if (!save.isPending) save.mutate(); }} className="mt-4 space-y-3">
          <div className="text-sm text-white">{t('Laisser un avis')}</div>
          <Stars value={rating} onChange={setRating} />
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={2} placeholder={t('Votre commentaire')} className={input} />
          {save.isError && <p className="text-sm text-red-300">Erreur</p>}
          <button type="submit" disabled={save.isPending} className={primaryBtn}>{t('Publier l\'avis')}</button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-stone"><Link to="/login" className="text-ember">{t('Connectez-vous pour laisser un avis.')}</Link></p>
      )}
    </section>
  );
}

export function ContactSellerButton({ listingId }: { listingId: number }) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const mutation = useMutation({
    mutationFn: () => startConversation(listingId, body),
    onSuccess: (detail) => navigate(`/messages/${detail.conversation.id}`)
  });

  return (
    <>
      <button type="button" onClick={() => (user ? setOpen(true) : navigate('/login', { state: { from: `/listing/${listingId}` } }))} className={`${ghostBtn} flex items-center gap-2`}>
        <MessageCircle size={16} /> {t('Envoyer un message')}
      </button>
      {open && (
        <Modal title={t('Envoyer un message')} onClose={() => setOpen(false)}>
          <form onSubmit={(event) => { event.preventDefault(); if (body.trim() && !mutation.isPending) mutation.mutate(); }} className="space-y-3">
            <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={4} placeholder={t('Votre message')} className={input} autoFocus />
            {mutation.isError && <p className="text-sm text-red-300">Erreur</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={mutation.isPending || !body.trim()} className={primaryBtn}>{t('Envoyer')}</button>
              <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>{t('Annuler')}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function CompareToggle({ listingId, className = '' }: { listingId: number; className?: string }) {
  const t = useT();
  const { ids, toggle } = useCompareStore();
  const active = ids.includes(listingId);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!toggle(listingId)) window.alert(t('Maximum 3 annonces dans le comparateur.'));
      }}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs ${active ? 'border-ember bg-ember text-white' : 'border-white/10 bg-black/40 text-white'} ${className}`}
    >
      {active ? <span className="flex items-center gap-1"><Check size={12} /> {t('Comparer')}</span> : t('Comparer')}
    </button>
  );
}

export function CompareBar() {
  const t = useT();
  const { ids, clear } = useCompareStore();
  if (ids.length === 0) return null;
  return (
    <div className="above-bottom-navigation fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/10 bg-[#121416] px-5 py-3 shadow-soft">
      <span className="text-sm text-white">{t('Comparateur')} ({ids.length}/{MAX_COMPARE})</span>
      <Link to="/compare" className={primaryBtn}>{t('Comparer')}</Link>
      <button type="button" onClick={clear} className="text-xs text-stone hover:text-white">{t('Vider')}</button>
    </div>
  );
}

export function ComparePage() {
  const t = useT();
  const { ids, remove } = useCompareStore();
  const query = useQuery({
    queryKey: ['compare', ids],
    queryFn: () => Promise.all(ids.map((id) => getListing(id))),
    enabled: ids.length > 0
  });
  const items = (query.data ?? []).filter(Boolean) as any[];

  const rows: [string, (item: any) => ReactNode][] = [
    ['Prix', (item) => formatMoney(item.price)],
    ['Catégorie', (item) => item.category],
    ['Ville', (item) => item.city ?? '-'],
    ['Année', (item) => item.year ?? '-'],
    ['Kilométrage', (item) => (item.mileage != null ? `${new Intl.NumberFormat('fr-FR').format(item.mileage)} km` : '-')],
    ['Carburant', (item) => item.fuel ?? '-'],
    ['Boîte', (item) => item.transmission ?? '-']
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-5xl uppercase text-white">{t('Comparer les annonces')}</h1>
      {ids.length === 0 ? (
        <p className="text-stone">{t('Ajoutez jusqu\'à 3 annonces pour les comparer.')} <Link to="/catalog" className="text-ember">Market</Link></p>
      ) : query.isLoading ? <LoadingIndicator panel /> : query.isError ? <LoadingError onRetry={() => void query.refetch()} /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-3 text-sm">
            <thead>
              <tr>
                <th />
                {items.map((item) => (
                  <th key={item.id} className="align-top text-left font-normal">
                    <div className={card}>
                      {firstImage(item.imageUrl) && <LoadingImage src={thumbUrl(assetUrl(firstImage(item.imageUrl)!))} alt="" loading="lazy" className="mb-3 h-32 w-full rounded-2xl" />}
                      <Link to={`/listing/${item.id}`} className="font-display text-xl uppercase text-white">{item.title}</Link>
                      <button type="button" onClick={() => remove(item.id)} className="mt-2 block text-xs text-red-300">{t('Retirer')}</button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, render]) => (
                <tr key={label}>
                  <td className="whitespace-nowrap text-stone">{t(label)}</td>
                  {items.map((item) => <td key={item.id} className="rounded-2xl border border-white/10 bg-[#121416] px-4 py-3 text-white">{render(item)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function useUnreadCount(enabled: boolean, userEmail?: string) {
  return useQuery({
    queryKey: ['unread-count', userEmail],
    queryFn: () => getUnreadCount(),
    enabled,
    refetchInterval: 10000,
    refetchIntervalInBackground: true
  });
}

export function MessageNotifier({ icon }: { icon?: string }) {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const previousCount = useRef<number | null>(null);
  const [toast, setToast] = useState<{ id: number; title: string; body: string } | null>(null);
  const [dismissedPrompt, setDismissedPrompt] = useState(() => sessionStorage.getItem('notif-prompt-dismissed') === '1');
  useEffect(() => {
    if (dismissedPrompt) sessionStorage.setItem('notif-prompt-dismissed', '1');
  }, [dismissedPrompt]);

  useEffect(() => {
    if (!('Notification' in window)) return;
    const sync = () => setPermission(Notification.permission);
    window.addEventListener('focus', sync);
    window.addEventListener('click', sync);
    return () => { window.removeEventListener('focus', sync); window.removeEventListener('click', sync); };
  }, []);

  useEffect(() => {
    if (!user || unread?.count === undefined) {
      previousCount.current = null;
      return;
    }
    const previous = previousCount.current;
    previousCount.current = unread.count;
    if (previous === null || unread.count <= previous) return;

    let cancelled = false;
    (async () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      const conversations = await getConversations().catch(() => []);
      if (cancelled) return;
      const latest = conversations
        .filter((conversation) => conversation.unreadCount > 0)
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())[0];
      const title = latest ? `Nouveau message de ${latest.otherUserName}` : 'Nouveau message - SpeedShift';
      const body = latest ? `${latest.listingTitle} : ${latest.lastMessage}` : 'Vous avez reçu un nouveau message.';
      const target = latest ? `/messages/${latest.id}` : '/messages';

      if (!document.hidden) {
        setToast({ id: Date.now(), title, body });
        window.setTimeout(() => setToast((current) => (current && Date.now() - current.id >= 6000 ? null : current)), 6000);
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        const options = { body, icon, tag: 'speedshift-message', data: { url: target } };
        const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
        if (registration) {
          // Seule voie supportée sur mobile (Android/iOS) : le constructeur Notification y est refusé.
          await registration.showNotification(title, options);
        } else {
          const notification = new Notification(title, options);
          notification.onclick = () => {
            window.focus();
            navigate(target);
            notification.close();
          };
        }
      }
    })();
    return () => { cancelled = true; };
  }, [user, unread?.count, navigate, queryClient, icon]);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = unread?.count ? `(${unread.count}) ${base}` : base;
  }, [unread?.count]);

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const showPrompt = Boolean(user) && !toast && (permission === 'default' || permission === 'denied') && !dismissedPrompt;

  if (showPrompt) {
    return (
      <div className="above-bottom-navigation fixed left-4 right-4 z-[60] max-w-sm rounded-2xl border border-ember/40 bg-[#121416] p-4 shadow-2xl sm:right-auto">
        <div className="flex items-center gap-2 text-sm font-semibold text-white"><MessageCircle size={16} className="text-ember" />Notifications de messages</div>
        <div className="mt-1 text-sm text-stone">
          {permission === 'denied'
            ? 'Les notifications sont bloquées. Cliquez sur le cadenas à gauche de l’adresse du site, puis autorisez « Notifications ».'
            : 'Activez les notifications pour être prévenu dès que vous recevez un message.'}
        </div>
        <div className="mt-3 flex gap-2">
          {permission === 'default' && (
            <button type="button" onClick={() => void Notification.requestPermission().then(setPermission)} className="rounded-full bg-ember px-4 py-2 text-sm font-medium text-white">Activer</button>
          )}
          <button type="button" onClick={() => setDismissedPrompt(true)} className="rounded-full border border-white/10 px-4 py-2 text-sm text-stone hover:text-white">Plus tard</button>
        </div>
      </div>
    );
  }

  if (!toast) return null;
  return (
    <button
      type="button"
      onClick={() => { setToast(null); navigate('/messages'); }}
      className="above-bottom-navigation fixed right-4 z-[60] max-w-sm rounded-2xl border border-ember/40 bg-[#121416] p-4 text-left shadow-2xl"
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-white"><MessageCircle size={16} className="text-ember" />{toast.title}</div>
      <div className="mt-1 line-clamp-2 text-sm text-stone">{toast.body}</div>
    </button>
  );
}

function ConversationAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <span className="chat-avatar" aria-hidden="true">{initials || '?'}</span>;
}

function ListingThumbnail({ conversation }: { conversation: ConversationSummary }) {
  const image = firstImage(conversation.listingImageUrl);
  return image
    ? <LoadingImage src={thumbUrl(image)} alt="" className="chat-listing-image" loading="lazy" />
    : <span className="chat-listing-image chat-listing-placeholder" aria-hidden="true"><ImageOff size={20} /></span>;
}

function messageDate(value: string, locale: string, t: (text: string) => string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (day.getTime() === start.getTime()) return t("Aujourd'hui");
  start.setDate(start.getDate() - 1);
  if (day.getTime() === start.getTime()) return t('Hier');
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

function messageTime(value: string, locale: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date);
}

function ChatSkeleton() {
  const t = useT();
  return <div role="status" className="chat-skeleton"><span className="sr-only">{t('Chargement en cours…')}</span>{[1, 2, 3].map((item) => <div key={item} className="chat-skeleton-row"><span /><div><i /><i /></div></div>)}</div>;
}

export function MessagesPage() {
  const t = useT();
  const lang = useLangStore((state) => state.lang);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'buying' | 'selling'>('all');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['conversations'], queryFn: getConversations, refetchInterval: 10000 });
  const filters = [['all', 'Tous'], ['unread', 'Non lus'], ['buying', 'Achats'], ['selling', 'Ventes']] as const;
  const rolesAvailable = !data || data.every((item) => typeof item.buyer === 'boolean');
  const filtered = data?.filter((item) => {
    const text = `${item.otherUserName} ${item.listingTitle} ${item.lastMessage}`.toLocaleLowerCase(lang);
    return text.includes(search.trim().toLocaleLowerCase(lang)) &&
      (filter === 'all' || (filter === 'unread' && item.unreadCount > 0) || (filter === 'buying' && item.buyer === true) || (filter === 'selling' && item.buyer === false));
  });
  return (
    <section className="chat-shell chat-list">
      <header className="chat-list-header">
        <div className="chat-eyebrow">SPEEDSHIFT</div>
        <h1>{t('Messages')}</h1>
        <p>{t('Vos conversations au même endroit.')}</p>
        <label className="chat-search">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">{t('Rechercher une conversation')}</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Rechercher une conversation')} />
        </label>
        <div className="chat-filters" role="group" aria-label={t('Filtrer les conversations')}>
          {filters.map(([value, label]) => <button key={value} type="button" disabled={!rolesAvailable && (value === 'buying' || value === 'selling')} aria-pressed={filter === value} onClick={() => setFilter(value)}>{t(label)}</button>)}
        </div>
        {!rolesAvailable && <p role="status">{t('Les filtres achats et ventes nécessitent une mise à jour du serveur.')}</p>}
      </header>
      {isLoading && <ChatSkeleton />}
      {isError && !data && <LoadingError onRetry={() => void refetch()} />}
      {filtered?.length === 0 && <div className="chat-empty"><span><MessageCircle size={30} aria-hidden="true" /></span><strong>{t(data?.length ? 'Aucune conversation trouvée.' : 'Aucun message pour le moment')}</strong><p>{t(data?.length ? 'Essayez une autre recherche ou un autre filtre.' : 'Vos échanges avec les vendeurs et acheteurs apparaîtront ici.')}</p></div>}
      <div className="chat-list-items">
        {filtered?.map((conversation) => (
          <Link key={conversation.id} to={`/messages/${conversation.id}`} className="chat-conversation">
            <ConversationAvatar name={conversation.otherUserName} />
            <div className="chat-conversation-content">
              <div className="chat-conversation-heading"><strong>{conversation.otherUserName}</strong><time>{messageDate(conversation.lastMessageAt, lang, t) === t("Aujourd'hui") ? messageTime(conversation.lastMessageAt, lang) : messageDate(conversation.lastMessageAt, lang, t)}</time></div>
              <div className="chat-conversation-listing">{conversation.listingTitle}</div>
              <div className="chat-conversation-heading"><span className="chat-preview">{conversation.lastMessage}</span>{conversation.unreadCount > 0 && <span className="chat-badge" aria-label={`${conversation.unreadCount} ${t('messages non lus')}`}>{conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}</span>}</div>
            </div>
            <ListingThumbnail conversation={conversation} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function MessageThreadPage() {
  const t = useT();
  const lang = useLangStore((state) => state.lang);
  const id = Number(useParams().id);
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['conversation', id], queryFn: () => getConversation(id), refetchInterval: 5000, enabled: Number.isFinite(id) && id > 0 });
  const send = useMutation({
    mutationFn: (text: string) => sendMessage(id, text),
    onSuccess: (detail, text) => {
      setBody((current) => current === text ? '' : current);
      queryClient.setQueryData(['conversation', id], detail);
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    }
  });
  const submit = () => {
    const text = body.trim();
    if (text && !send.isPending) send.mutate(text);
  };
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' });
    void queryClient.invalidateQueries({ queryKey: ['unread-count'] });
  }, [data?.messages.length, queryClient]);

  return (
    <section className="chat-shell chat-thread">
      <header className="chat-thread-header">
        <Link to="/messages" className="chat-icon-button" aria-label={t('Retour')}><ArrowLeft size={20} /></Link>
        {data && <><ConversationAvatar name={data.conversation.otherUserName} /><div><h1>{data.conversation.otherUserName}</h1><p>{t('Conversation')}</p></div></>}
      </header>
      {(!Number.isFinite(id) || id <= 0) && <p role="alert" className="chat-notice">{t('Impossible de charger ces données.')}</p>}
      {id > 0 && isLoading && <ChatSkeleton />}
      {isError && !data && <LoadingError onRetry={() => void refetch()} />}
      {data && <>
        <div className="chat-listing-card">
          <ListingThumbnail conversation={data.conversation} />
          <div className="chat-listing-info"><strong>{data.conversation.listingTitle}</strong>{data.conversation.listingPrice != null && <span>{formatMoney(data.conversation.listingPrice)}</span>}</div>
          {!data.conversation.listingDeleted && <Link to={`/listing/${data.conversation.listingId}`} className="chat-listing-link">{t("Voir l'annonce")}</Link>}
        </div>
        {(data.conversation.listingDeleted || data.conversation.listingStatus?.toLowerCase() === 'sold') && <p className="chat-notice">{t(data.conversation.listingDeleted ? 'Cette annonce a été supprimée.' : 'Cette annonce est vendue.')}</p>}
        <div className="chat-messages">
          {data.messages.map((message, index) => {
            const date = messageDate(message.createdAt, lang, t);
            const previousDate = index > 0 ? messageDate(data.messages[index - 1].createdAt, lang, t) : null;
            return <div key={message.id} className="chat-message-group">
              {date !== previousDate && <div className="chat-date">{date}</div>}
              <div className={`chat-bubble ${message.mine ? 'chat-bubble--mine' : ''}`}>
                <p>{message.body}</p>
                <div className="chat-bubble-meta"><time>{messageTime(message.createdAt, lang)}</time>{message.mine && (message.readAt ? <CheckCheck size={15} aria-label={t('Lu')} /> : <Check size={15} aria-label={t('Envoyé')} />)}</div>
              </div>
            </div>;
          })}
          {send.isPending && <div className="chat-sending" role="status">{t('Envoi en cours…')}</div>}
          <div ref={bottom} />
        </div>
        {send.isError && <div className="chat-send-error" role="alert"><span>{t("Échec de l'envoi.")}</span><button type="button" onClick={submit} disabled={send.isPending || !body.trim()}>{t('Réessayer')}</button></div>}
        <div className="chat-quick-replies">{['Est-ce toujours disponible ?', 'Dernier prix ?'].map((reply) => <button key={reply} type="button" onClick={() => setBody(t(reply))}>{t(reply)}</button>)}</div>
        <form onSubmit={(event) => { event.preventDefault(); submit(); }} className="chat-compose">
          <input value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder={t('Écrivez un message…')} aria-label={t('Écrivez un message…')} />
          <button type="submit" disabled={send.isPending || !body.trim()} aria-label={t('Envoyer')}><Send size={20} /></button>
        </form>
      </>}
    </section>
  );
}

function BarChart({ title, data }: { title: string; data: DayCount[] }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  return (
    <div className={card}>
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-xl uppercase text-white">{title}</h4>
        <span className="text-sm text-stone">{data.reduce((sum, item) => sum + item.count, 0)}</span>
      </div>
      <div className="flex h-32 items-end gap-0.5">
        {data.map((item) => (
          <div key={item.date} title={`${item.date}: ${item.count}`} className="flex-1 rounded-t bg-ember/80" style={{ height: `${Math.max(2, (item.count / max) * 100)}%` }} />
        ))}
      </div>
    </div>
  );
}

function Distribution({ title, data }: { title: string; data: LabelCount[] }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  return (
    <div className={card}>
      <h4 className="mb-3 text-xl uppercase text-white">{title}</h4>
      <div className="space-y-2">
        {data.map((item) => (
          <div key={item.label} className="text-sm">
            <div className="flex justify-between text-stone"><span>{item.label}</span><span>{item.count}</span></div>
            <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-ember" style={{ width: `${(item.count / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminAnalyticsTab() {
  const t = useT();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-analytics'], queryFn: () => getAdminAnalytics(30) });
  const [googleDays, setGoogleDays] = useState(30);
  const audienceRange = useMemo(() => {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 89);
    return { from: localDateString(from), to: localDateString(to) };
  }, []);
  const audience = useQuery({
    queryKey: ['admin-analytics-audience', audienceRange.from, audienceRange.to],
    queryFn: async () => {
      const [visitors, activity] = await Promise.all([
        getVisitorStats(90),
        getAdminActivity(audienceRange.from, audienceRange.to)
      ]);
      return { visitors, activity };
    }
  });
  const googleAnalytics = useQuery({
    queryKey: ['admin-google-analytics', googleDays],
    queryFn: () => getAdminGoogleAnalytics(googleDays)
  });
  if (isLoading) return <LoadingIndicator panel />;
  if (isError || !data) return <LoadingError onRetry={() => void refetch()} />;
  const totals: [string, number][] = [
    ['Vues', data.totalViews],
    ['Contacts', data.totalContacts],
    ['Signalements', data.openReports],
    ['Messages', data.totalConversations]
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {totals.map(([label, value]) => (
          <div key={label} className={card}><div className="text-xs uppercase text-stone">{t(label)}</div><div className="font-display text-4xl text-white">{value}</div></div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <BarChart title="Annonces / jour" data={data.listingsByDay} />
        <BarChart title="Inscriptions / jour" data={data.usersByDay} />
        <BarChart title={`${t('Vues')} / jour`} data={data.viewsByDay} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Distribution title={t('Catégorie')} data={data.listingsByCategory} />
        <Distribution title="Statut" data={data.listingsByStatus} />
      </div>
      <section className={`${card} space-y-4`}>
        <div>
          <h3 className="text-xl uppercase text-white">{t('Audience SpeedShift')}</h3>
          <p className="mt-1 text-sm text-stone">{t('Visiteurs suivis par la plateforme, indépendamment des rapports GA4.')}</p>
        </div>
        {audience.isLoading && <LoadingIndicator />}
        {audience.isError && <LoadingError onRetry={() => void audience.refetch()} />}
        {audience.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={card}>
                <div className="text-xs uppercase text-stone">{t('Visiteurs uniques (90 jours)')}</div>
                <div className="font-display text-4xl text-white">{audience.data.visitors.periodUniqueVisitors}</div>
              </div>
              <div className={card}>
                <div className="text-xs uppercase text-stone">{t('Temps visible moyen / visiteur')}</div>
                <div className="font-display text-4xl text-white">{formatAnalyticsDuration(audience.data.activity.averageSecondsPerVisitor)}</div>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-white">{t('Visiteurs uniques par jour : inscrits et anonymes')}</h4>
              <div className="max-h-80 overflow-auto">
                <table className="admin-responsive-table w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase text-stone"><tr>
                    <th className="p-3">{t('Date')}</th>
                    <th className="p-3">{t('Visiteurs uniques')}</th>
                    <th className="p-3">{t('Inscrits')}</th>
                    <th className="p-3">{t('Anonymes')}</th>
                  </tr></thead>
                  <tbody>{audience.data.visitors.dailyData.map((day) => (
                    <tr key={day.date} className="border-t border-white/5">
                      <td data-label={t('Date')} className="p-3">{day.date}</td>
                      <td data-label={t('Visiteurs uniques')} className="p-3">{day.visitorCount}</td>
                      <td data-label={t('Inscrits')} className="p-3">{day.registeredVisitors}</td>
                      <td data-label={t('Anonymes')} className="p-3">{day.anonymousVisitors}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-white">{t('Temps actif par utilisateur inscrit (90 jours)')}</h4>
              <div className="max-h-80 overflow-auto">
                <table className="admin-responsive-table w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase text-stone"><tr>
                    <th className="p-3">{t('Utilisateur')}</th>
                    <th className="p-3">{t('Temps actif')}</th>
                    <th className="p-3">{t('Jours actifs')}</th>
                  </tr></thead>
                  <tbody>{audience.data.activity.users.map((user) => (
                    <tr key={user.userId} className="border-t border-white/5">
                      <td data-label={t('Utilisateur')} className="p-3"><span className="text-white">{user.firstName} {user.lastName}</span><span className="block text-xs text-stone">{user.email}</span></td>
                      <td data-label={t('Temps actif')} className="p-3">{formatAnalyticsDuration(user.totalSeconds)}</td>
                      <td data-label={t('Jours actifs')} className="p-3">{user.activeDays}</td>
                    </tr>
                  ))}</tbody>
                </table>
                {audience.data.activity.users.length === 0 && <p className="p-3 text-sm text-stone">{t('Aucune activité enregistrée pour cette période.')}</p>}
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-white">{t('Temps actif par visiteur anonyme (90 jours)')}</h4>
              <div className="max-h-80 overflow-auto">
                <table className="admin-responsive-table w-full min-w-[420px] text-left text-sm">
                  <thead className="text-xs uppercase text-stone"><tr>
                    <th className="p-3">{t('Visiteur')}</th>
                    <th className="p-3">{t('Temps actif')}</th>
                    <th className="p-3">{t('Jours actifs')}</th>
                  </tr></thead>
                  <tbody>{audience.data.activity.anonymousVisitors.map((visitor) => (
                    <tr key={visitor.visitorId} className="border-t border-white/5">
                      <td data-label={t('Visiteur')} className="p-3">{t('Anonyme')} #{visitor.visitorId.slice(0, 8)}</td>
                      <td data-label={t('Temps actif')} className="p-3">{formatAnalyticsDuration(visitor.totalSeconds)}</td>
                      <td data-label={t('Jours actifs')} className="p-3">{visitor.activeDays}</td>
                    </tr>
                  ))}</tbody>
                </table>
                {audience.data.activity.anonymousVisitors.length === 0 && <p className="p-3 text-sm text-stone">{t('Aucune activité enregistrée pour cette période.')}</p>}
              </div>
            </div>
            <p className="text-xs text-stone/70">{t('Le temps est estimé lorsque l’onglet est visible. Un visiteur unique correspond à un navigateur; s’il se connecte au moins une fois dans la journée, il est compté comme inscrit.')}</p>
          </>
        )}
      </section>
      <section className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xl uppercase text-white">{t('Google Analytics 4')}</h3>
            <p className="mt-1 text-sm text-stone">{t('Données d’acquisition et de fréquentation de Google Analytics.')}</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-stone">
            {t('Période')}
            <select value={googleDays} onChange={(event) => setGoogleDays(Number(event.target.value))} className="rounded-xl border border-white/10 bg-[#0d0f10] px-3 py-2 text-white">
              <option value={7}>{t('7 derniers jours')}</option>
              <option value={30}>{t('30 derniers jours')}</option>
              <option value={90}>{t('90 derniers jours')}</option>
            </select>
          </label>
        </div>
        {googleAnalytics.isLoading && <LoadingIndicator />}
        {googleAnalytics.isError && <LoadingError onRetry={() => void googleAnalytics.refetch()} />}
        {googleAnalytics.data && !googleAnalytics.data.configured && (
          <p role="status" className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
            {t('Google Analytics n’est pas configuré. Ajoutez GOOGLE_ANALYTICS_PROPERTY_ID et GOOGLE_ANALYTICS_CREDENTIALS_JSON au backend.')}
          </p>
        )}
        {googleAnalytics.data?.configured && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                [t('Visiteurs actifs'), googleAnalytics.data.activeUsers],
                [t('Sessions'), googleAnalytics.data.sessions],
                [t('Pages vues'), googleAnalytics.data.views],
                [t('Inscriptions confirmées'), googleAnalytics.data.signups],
                [t('Contacts annonce'), googleAnalytics.data.contacts]
              ].map(([label, value]) => (
                <div key={label} className={card}>
                  <div className="text-xs uppercase text-stone">{label}</div>
                  <div className="font-display text-4xl text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <BarChart title={t('Visiteurs actifs / jour (GA4)')} data={googleAnalytics.data.dailyData.map((item) => ({ date: item.date, count: item.activeUsers }))} />
              <BarChart title={t('Sessions / jour (GA4)')} data={googleAnalytics.data.dailyData.map((item) => ({ date: item.date, count: item.sessions }))} />
              <BarChart title={t('Pages vues / jour (GA4)')} data={googleAnalytics.data.dailyData.map((item) => ({ date: item.date, count: item.views }))} />
              <Distribution title={t('Sources des visiteurs')} data={googleAnalytics.data.visitorSources.map((item) => ({ label: item.source, count: item.visitors }))} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Distribution title={t('Nouveaux et visiteurs récurrents')} data={googleAnalytics.data.newVsReturning} />
              <Distribution title={t('Appareils')} data={googleAnalytics.data.deviceCategories} />
              <Distribution title={t('Pays')} data={googleAnalytics.data.countries} />
              <Distribution title={t('Villes')} data={googleAnalytics.data.cities} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className={`${card} space-y-3`}>
                <h4 className="text-xl uppercase text-white">{t('Pages d’arrivée')}</h4>
                <div className="max-h-80 overflow-auto">
                  <table className="admin-responsive-table w-full min-w-[440px] text-left text-sm">
                    <thead className="text-xs uppercase text-stone"><tr>
                      <th className="p-3">{t('Page')}</th><th className="p-3">{t('Sessions')}</th><th className="p-3">{t('Visiteurs actifs')}</th>
                    </tr></thead>
                    <tbody>{googleAnalytics.data.landingPages.map((page) => (
                      <tr key={page.page} className="border-t border-white/5">
                        <td data-label={t('Page')} className="max-w-[360px] truncate p-3" title={page.page}>{page.page}</td>
                        <td data-label={t('Sessions')} className="p-3">{page.sessions}</td>
                        <td data-label={t('Visiteurs actifs')} className="p-3">{page.visitors}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
              <div className={`${card} space-y-3`}>
                <h4 className="text-xl uppercase text-white">{t('Entonnoir de conversion')}</h4>
                <p className="text-xs text-stone">{t('Étapes : session démarrée, inscription vérifiée, contact sur une annonce.')}</p>
                {googleAnalytics.data.funnel === null ? (
                  <p role="alert" className="text-sm text-red-400">{t('Entonnoir indisponible : réponse Google Analytics incomplète.')}</p>
                ) : googleAnalytics.data.funnel.length === 0 ? (
                  <p className="text-sm text-stone">{t('Aucune donnée pour cette période.')}</p>
                ) : (
                <table className="admin-responsive-table w-full text-left text-sm">
                  <thead className="text-xs uppercase text-stone"><tr>
                    <th className="p-3">{t('Étape')}</th><th className="p-3">{t('Utilisateurs')}</th><th className="p-3">{t('Taux de passage')}</th>
                  </tr></thead>
                  <tbody>{googleAnalytics.data.funnel.map((step) => (
                    <tr key={step.step} className="border-t border-white/5">
                      <td data-label={t('Étape')} className="p-3">{step.step}</td>
                      <td data-label={t('Utilisateurs')} className="p-3">{step.users ?? t('Indisponible')}</td>
                      <td data-label={t('Taux de passage')} className="p-3">{step.completionRate == null ? t('Indisponible') : `${(step.completionRate * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`}</td>
                    </tr>
                  ))}</tbody>
                </table>
                )}
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className={`${card} space-y-3`}>
                <h4 className="text-xl uppercase text-white">{t('Inscriptions et contacts par source')}</h4>
                <div className="max-h-80 overflow-auto">
                  <table className="admin-responsive-table w-full min-w-[440px] text-left text-sm">
                    <thead className="text-xs uppercase text-stone"><tr>
                      <th className="p-3">{t('Source / support')}</th><th className="p-3">{t('Inscriptions')}</th><th className="p-3">{t('Contacts')}</th>
                    </tr></thead>
                    <tbody>{googleAnalytics.data.conversionsBySource.map((item) => (
                      <tr key={item.source} className="border-t border-white/5">
                        <td data-label={t('Source / support')} className="p-3">{item.source}</td><td data-label={t('Inscriptions')} className="p-3">{item.signups}</td><td data-label={t('Contacts')} className="p-3">{item.contacts}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
              <div className={`${card} space-y-3`}>
                <h4 className="text-xl uppercase text-white">{t('Sessions par source et par jour')}</h4>
                <div className="max-h-80 overflow-auto">
                  <table className="admin-responsive-table w-full min-w-[360px] text-left text-sm">
                    <thead className="text-xs uppercase text-stone"><tr>
                      <th className="p-3">{t('Date')}</th><th className="p-3">{t('Source / support')}</th><th className="p-3">{t('Sessions')}</th>
                    </tr></thead>
                    <tbody>{googleAnalytics.data.sourceTrends.map((item, index) => (
                      <tr key={`${item.date}-${item.source}-${index}`} className="border-t border-white/5">
                        <td data-label={t('Date')} className="p-3">{item.date}</td><td data-label={t('Source / support')} className="p-3">{item.source}</td><td data-label={t('Sessions')} className="p-3">{item.sessions}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => downloadAdminCsv('users')} className={ghostBtn}>{t('Exporter les utilisateurs (CSV)')}</button>
        <button type="button" onClick={() => downloadAdminCsv('listings')} className={ghostBtn}>{t('Exporter les annonces (CSV)')}</button>
      </div>
    </div>
  );
}

export function AdminReportsTab() {
  const t = useT();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-reports'], queryFn: getAdminReports });
  const resolve = useMutation({
    mutationFn: (args: { id: number; status: 'RESOLVED' | 'DISMISSED'; archive: boolean }) => resolveAdminReport(args.id, args.status, args.archive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    }
  });
  if (isLoading) return <LoadingIndicator panel />;
  if (isError || !data) return <LoadingError onRetry={() => void refetch()} />;
  if (data.length === 0) return <p className="text-stone">{t('Aucun signalement.')}</p>;
  return (
    <div className="space-y-3">
      {resolve.isError && <p role="alert" className="text-sm text-red-300">Erreur</p>}
      {data.map((report) => (
        <div key={report.id} className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to={`/listing/${report.listingId}`} className="font-medium text-white hover:text-ember">{report.listingTitle}</Link>
            <span className={`rounded-full px-3 py-1 text-xs ${report.status === 'OPEN' ? 'bg-ember/20 text-ember' : 'bg-white/10 text-stone'}`}>{report.status}</span>
          </div>
          <div className="mt-1 text-sm text-stone">{report.reason}{report.details ? ` — ${report.details}` : ''}</div>
          <div className="text-xs text-stone/70">{report.reporterEmail} · {new Date(report.createdAt).toLocaleString()}</div>
          {report.status === 'OPEN' && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'RESOLVED', archive: false })} className={ghostBtn}>{t('Résoudre')}</button>
              <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'DISMISSED', archive: false })} className={ghostBtn}>{t('Rejeter')}</button>
              <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'RESOLVED', archive: true })} className={ghostBtn}>{t('Archiver l\'annonce')}</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function AdminAuditTab() {
  const t = useT();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-audit'], queryFn: getAdminAudit });
  if (isLoading) return <LoadingIndicator panel />;
  if (isError || !data) return <LoadingError onRetry={() => void refetch()} />;
  if (data.length === 0) return <p className="text-stone">{t('Aucune entrée.')}</p>;
  return (
    <div className="overflow-x-auto rounded-3xl border border-white/10 bg-[#121416]">
      <table className="admin-responsive-table w-full min-w-[600px] text-left text-sm">
        <thead className="text-xs uppercase text-stone"><tr><th className="p-3">Date</th><th className="p-3">Admin</th><th className="p-3">Action</th><th className="p-3">Cible</th><th className="p-3">Détails</th></tr></thead>
        <tbody>
          {data.map((entry) => (
            <tr key={entry.id} className="border-t border-white/5 text-stone">
              <td data-label="Date" className="whitespace-nowrap p-3">{new Date(entry.createdAt).toLocaleString()}</td>
              <td data-label="Admin" className="p-3">{entry.adminEmail}</td>
              <td data-label="Action" className="p-3 text-white">{entry.action}</td>
              <td data-label="Cible" className="p-3">{entry.targetType} {entry.targetId ?? ''}</td>
              <td data-label="Détails" className="p-3">{entry.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
