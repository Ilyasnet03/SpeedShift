import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Flag, Link2, MessageCircle, Share2, Star, Trash2 } from 'lucide-react';
import {
  assetUrl,
  deleteAgencyReview,
  deleteSellerReview,
  getAdminAudit,
  getAdminReports,
  getAgencyReviews,
  getListing,
  getSellerReviews,
  getUnreadCount,
  listingShareUrl,
  recordListingEvent,
  reportListing,
  resolveAdminReport,
  saveAgencyReview,
  saveSellerReview,
  startConversation,
  thumbUrl
} from './services/api';
import { useAuthStore } from './store/authStore';
import { MAX_COMPARE, useCompareStore } from './store/compareStore';
import { LANGS, useLangStore, useT } from './lib/i18n';
import { LoadingError, LoadingIndicator } from './LoadingIndicator';
import { LoadingImage } from './LoadingImage';
import { AdminEmpty, AdminFilters, AdminList, AdminListItem, AdminSearch, AdminSectionHeader, type ChipTone, ShowMoreButton, StatusChip, useShowMore } from './pages/admin/AdminShell';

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

const formatMoney = (value: number | string | null | undefined) =>
  value != null && Number(value) > 0 ? `${new Intl.NumberFormat('fr-FR').format(Number(value))} MAD` : 'Prix sur demande';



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

export function ShareButtons({ listingId, title, price, city }: { listingId: number; title: string; price?: unknown; city?: string | null }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const url = listingShareUrl(listingId);
  const text = `${title} - SpeedShift`;
  // Message WhatsApp lisible même sans aperçu : titre, prix et ville, puis le lien (qui affiche la photo).
  const amount = Number(price);
  const details = [Number.isFinite(amount) && amount > 0 ? `${amount.toLocaleString('fr-MA')} DH` : null, city || null].filter(Boolean).join(' · ');
  const whatsappText = `*${title}*${details ? `\n${details}` : ''}\nÀ voir sur SpeedShift : ${url}`;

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
      <a href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`} target="_blank" rel="noreferrer" onClick={track} className={ghostBtn}>WhatsApp</a>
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

export function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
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

type ReviewTarget = { kind: 'seller' | 'agency'; id: number };

const reviewApi = {
  seller: { get: getSellerReviews, save: saveSellerReview, remove: deleteSellerReview },
  agency: { get: getAgencyReviews, save: saveAgencyReview, remove: deleteAgencyReview }
};

export function SellerReviews({ sellerId }: { sellerId: number }) {
  return <Reviews target={{ kind: 'seller', id: sellerId }} />;
}

export function AgencyReviews({ agencyId, className }: { agencyId: number; className?: string }) {
  return <Reviews target={{ kind: 'agency', id: agencyId }} className={className} />;
}

/** Note moyenne et nombre d'avis, partagés avec la section des avis (même requête en cache). */
export function useReviewSummary(target: ReviewTarget, enabled = true) {
  const user = useAuthStore((state) => state.user);
  return useQuery({ queryKey: [`${target.kind}-reviews`, target.id, user?.email], queryFn: () => reviewApi[target.kind].get(target.id), enabled });
}

/**
 * Avis sur un vendeur ou une agence. Le formulaire n'apparaît qu'à ceux qui ont le droit de noter :
 * ils ont contacté le vendeur par la messagerie, ou l'agence par WhatsApp, appel ou e-mail depuis SpeedShift.
 */
function Reviews({ target, className = card }: { target: ReviewTarget; className?: string }) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const api = reviewApi[target.kind];
  const key = [`${target.kind}-reviews`, target.id, user?.email];
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const { data, isLoading, isError, refetch } = useReviewSummary(target);
  const mine = data?.reviews.find((review) => review.mine);
  const refresh = (response: unknown) => queryClient.setQueryData(key, response);
  const save = useMutation({ mutationFn: () => api.save(target.id, rating, comment), onSuccess: (response) => { refresh(response); setComment(''); } });
  const remove = useMutation({ mutationFn: () => api.remove(target.id), onSuccess: refresh });

  // Avis déjà publié : le formulaire repart de la note et du commentaire existants.
  useEffect(() => {
    if (mine) { setRating(mine.rating); setComment(mine.comment ?? ''); }
  }, [mine?.id, mine?.rating, mine?.comment]);

  const agency = target.kind === 'agency';
  return (
    <section className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl uppercase text-white">{agency ? t('Avis sur l’agence') : t('Avis sur le vendeur')}</h3>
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
              <span className="text-sm font-medium text-white" translate="no">{review.reviewerName}</span>
              <Stars value={review.rating} />
            </div>
            {review.comment && <p className="mt-1 text-sm text-stone" translate="no">{review.comment}</p>}
            {review.mine && (
              <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="mt-2 flex items-center gap-1 text-xs text-red-300">
                <Trash2 size={12} /> {t('Supprimer mon avis')}
              </button>
            )}
          </div>
        ))}
      </div>
      {!user ? (
        <p className="mt-4 text-sm text-stone"><Link to="/login" className="text-ember">{t('Connectez-vous pour laisser un avis.')}</Link></p>
      ) : data?.canReview ? (
        <form onSubmit={(event) => { event.preventDefault(); if (!save.isPending) save.mutate(); }} className="mt-4 space-y-3">
          <div className="text-sm text-white">{mine ? t('Modifier mon avis') : t('Laisser un avis')}</div>
          <Stars value={rating} onChange={setRating} />
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={2} placeholder={t('Votre commentaire')} className={input} />
          {save.isError && <p role="alert" className="text-sm text-red-300">{save.error instanceof Error && save.error.message ? save.error.message : 'Erreur'}</p>}
          <button type="submit" disabled={save.isPending} className={primaryBtn}>{mine ? t('Enregistrer') : t('Publier l\'avis')}</button>
        </form>
      ) : data ? (
        <p className="mt-4 text-sm text-stone">
          {agency
            ? 'Vous pourrez noter cette agence après l’avoir contactée depuis la fiche d’un de ses véhicules (WhatsApp, appel ou e-mail).'
            : 'Vous pourrez noter ce vendeur après l’avoir contacté par la messagerie SpeedShift.'}
        </p>
      ) : null}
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
    // Rien en arrière-plan : un onglet oublié empêcherait la base Neon de s'endormir. Mise à jour au retour sur l'onglet.
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always'
  });
}

const REPORT_STATUS: Record<string, { label: string; tone: ChipTone }> = { OPEN: { label: 'À traiter', tone: 'accent' }, RESOLVED: { label: 'Résolu', tone: 'success' }, DISMISSED: { label: 'Rejeté', tone: 'neutral' } };

export function AdminReportsTab() {
  const t = useT();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'OPEN' | 'DONE' | 'ALL'>('OPEN');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-reports'], queryFn: getAdminReports });
  const resolve = useMutation({
    mutationFn: (args: { id: number; status: 'RESOLVED' | 'DISMISSED'; archive: boolean }) => resolveAdminReport(args.id, args.status, args.archive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    }
  });
  const reports = data ?? [];
  const open = reports.filter((report) => report.status === 'OPEN');
  const shown = filter === 'OPEN' ? open : filter === 'DONE' ? reports.filter((report) => report.status !== 'OPEN') : reports;
  return (
    <section className="space-y-5">
      <AdminSectionHeader title={t('Signalements')} description="Annonces signalées par les utilisateurs. Traitez d’abord celles qui sont « À traiter »." />
      {isLoading ? <LoadingIndicator panel /> : isError || !data ? <LoadingError onRetry={() => void refetch()} /> : (
        <>
          <AdminFilters id="reports" label="Filtrer les signalements" value={filter} onChange={setFilter} options={[
            { value: 'OPEN', label: 'À traiter', count: open.length },
            { value: 'DONE', label: 'Traités', count: reports.length - open.length },
            { value: 'ALL', label: 'Tous', count: reports.length }
          ]} />
          {resolve.isError && <p role="alert" className="text-sm text-red-400">{resolve.error instanceof Error ? resolve.error.message : 'Action impossible. Réessayez.'}</p>}
          {shown.length === 0 ? <AdminEmpty>{filter === 'OPEN' ? 'Aucun signalement à traiter. Tout est en ordre.' : t('Aucun signalement.')}</AdminEmpty> : (
            <AdminList>
              {shown.map((report) => {
                const status = REPORT_STATUS[report.status] ?? { label: report.status, tone: 'neutral' as ChipTone };
                return (
                  <AdminListItem key={report.id} className={report.status === 'OPEN' ? 'admin-item--alert' : ''}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <StatusChip tone={status.tone}>{status.label}</StatusChip>
                        <Link to={`/listing/${report.listingId}`} className="mt-1.5 block font-semibold text-white hover:text-ember">{report.listingTitle}</Link>
                      </div>
                      <time className="shrink-0 text-xs tabular-nums text-stone" dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                    </div>
                    <p className="admin-quote mt-3"><span className="font-medium text-white">{report.reason}</span>{report.details ? ` — ${report.details}` : ''}</p>
                    <p className="mt-2 truncate text-xs text-stone">Signalé par {report.reporterEmail}</p>
                    {report.status === 'OPEN' && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'RESOLVED', archive: false })} className="admin-button justify-center disabled:opacity-50"><Check size={14} aria-hidden="true" /> {t('Résoudre')}</button>
                        <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'DISMISSED', archive: false })} className="admin-button justify-center disabled:opacity-50">{t('Rejeter')}</button>
                        <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: report.id, status: 'RESOLVED', archive: true })} className="admin-button admin-button--danger col-span-2 justify-center disabled:opacity-50">{t('Archiver l\'annonce')}</button>
                      </div>
                    )}
                  </AdminListItem>
                );
              })}
            </AdminList>
          )}
        </>
      )}
    </section>
  );
}

export function AdminAuditTab() {
  const t = useT();
  const [search, setSearch] = useState('');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['admin-audit'], queryFn: getAdminAudit });
  const needle = search.trim().toLowerCase();
  const entries = (data ?? []).filter((entry) => !needle || `${entry.adminEmail ?? ''} ${entry.action} ${entry.targetType ?? ''} ${entry.targetId ?? ''} ${entry.details ?? ''}`.toLowerCase().includes(needle));
  const list = useShowMore(entries, 40, needle, 'admin-audit');
  return (
    <section className="space-y-5">
      <AdminSectionHeader title={t("Journal d'audit")} description="Chaque action d’administration, la plus récente en premier (200 dernières).">
        <div className="w-full sm:w-80"><AdminSearch value={search} onChange={setSearch} placeholder="Admin, action, cible…" label="Filtrer le journal" /></div>
      </AdminSectionHeader>
      {isLoading ? <LoadingIndicator panel /> : isError || !data ? <LoadingError onRetry={() => void refetch()} /> : entries.length === 0 ? <AdminEmpty>{data.length === 0 ? t('Aucune entrée.') : 'Aucune entrée ne correspond.'}</AdminEmpty> : (
        <div className="admin-card">
          <AdminList className="admin-timeline">
            {list.visible.map((entry) => (
              <AdminListItem key={entry.id} className="admin-timeline__item">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="font-medium text-white">{entry.action}</p>
                  <time className="text-xs tabular-nums text-stone" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
                </div>
                <p className="mt-0.5 text-xs text-stone">{entry.adminEmail ?? 'Système'}{entry.targetType ? ` · ${entry.targetType}${entry.targetId != null ? ` #${entry.targetId}` : ''}` : ''}</p>
                {entry.details && <p className="mt-1.5 break-words text-sm text-stone/90">{entry.details}</p>}
              </AdminListItem>
            ))}
          </AdminList>
          <ShowMoreButton rest={list.rest} onClick={list.more} step={40} />
        </div>
      )}
    </section>
  );
}
