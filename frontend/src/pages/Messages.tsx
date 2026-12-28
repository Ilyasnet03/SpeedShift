import { type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowLeft, ArrowUp, Check, CheckCheck, HandCoins, ImageOff, MessageCircle, Search } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useGoBack } from '../hooks/useGoBack';
import { OFFER_LABELS, OfferForm, offerError } from '../components/Offer';
import { answerOffer, getConversation, getConversations, makeOffer, sendMessage, thumbUrl, type ConversationDetail, type ConversationSummary, type MessageItem } from '../services/api';
import { useLangStore, useT } from '../lib/i18n';
import { LoadingError } from '../LoadingIndicator';
import { LoadingImage } from '../LoadingImage';

const EASE = [0.22, 1, 0.36, 1] as const;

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

const formatMoney = (value: number | string) => `${new Intl.NumberFormat('fr-FR').format(Number(value))} DH`;

/** Teinte stable par personne : on reconnaît un interlocuteur d'un coup d'œil. */
const AVATAR_TONES = ['#3b6fb6', '#b5553a', '#2f8a6a', '#8a5cb8', '#b0862b', '#3c8a99', '#a34a6d', '#5b6b7d'];
function avatarTone(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  return <span className="msg-avatar" aria-hidden="true" style={{ width: size, height: size, background: avatarTone(name), fontSize: size * 0.34 }}>{initials}</span>;
}

function Thumb({ conversation, className = 'msg-thumb' }: { conversation: ConversationSummary; className?: string }) {
  const image = firstImage(conversation.listingImageUrl);
  return image
    ? <LoadingImage src={thumbUrl(image)} alt="" className={className} loading="lazy" />
    : <span className={`${className} msg-thumb--empty`} aria-hidden="true"><ImageOff size={16} /></span>;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayLabel(value: string, locale: string, t: (text: string) => string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, today)) return t("Aujourd'hui");
  if (sameDay(date, yesterday)) return t('Hier');
  const sameYear = date.getFullYear() === today.getFullYear();
  return new Intl.DateTimeFormat(locale, sameYear ? { weekday: 'long', day: 'numeric', month: 'long' } : { dateStyle: 'medium' }).format(date);
}

function clock(value: string, locale: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date);
}

/** Heure si aujourd'hui, jour de la semaine cette semaine, sinon date courte. */
function listTime(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (sameDay(date, now)) return clock(value, locale);
  const days = (now.getTime() - date.getTime()) / 86400000;
  if (days < 6) return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date);
}

function ListSkeleton() {
  return (
    <div className="msg-skeleton" role="status" aria-label="Chargement">
      {[0, 1, 2, 3].map((item) => <div key={item}><span /><p><i /><i /></p></div>)}
    </div>
  );
}

type Filter = 'all' | 'unread' | 'buying' | 'selling';
const FILTERS: [Filter, string][] = [['all', 'Tous'], ['unread', 'Non lus'], ['buying', 'Achats'], ['selling', 'Ventes']];

function ConversationList({ activeId }: { activeId: number | null }) {
  const t = useT();
  const lang = useLangStore((state) => state.lang);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['conversations'], queryFn: getConversations, refetchInterval: 10000 });
  const rolesAvailable = !data || data.every((item) => typeof item.buyer === 'boolean');
  const unreadTotal = data?.reduce((sum, item) => sum + (item.unreadCount > 0 ? 1 : 0), 0) ?? 0;
  const filtered = useMemo(() => data?.filter((item) => {
    const text = `${item.otherUserName} ${item.listingTitle} ${item.lastMessage}`.toLocaleLowerCase(lang);
    return text.includes(search.trim().toLocaleLowerCase(lang))
      && (filter === 'all' || (filter === 'unread' && item.unreadCount > 0) || (filter === 'buying' && item.buyer === true) || (filter === 'selling' && item.buyer === false));
  }), [data, search, filter, lang]);

  return (
    <aside className="msg-list" aria-label={t('Conversations')}>
      <header className="msg-list__head">
        <div className="flex items-baseline justify-between gap-3">
          <h1>{t('Messages')}</h1>
          {unreadTotal > 0 && <span className="msg-list__count">{unreadTotal} non lu{unreadTotal > 1 ? 's' : ''}</span>}
        </div>
        <label className="msg-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">{t('Rechercher une conversation')}</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Rechercher')} />
        </label>
        <LayoutGroup id="msg-filters">
          <div className="msg-filters" role="tablist" aria-label={t('Filtrer les conversations')}>
            {FILTERS.map(([value, label]) => {
              const disabled = !rolesAvailable && (value === 'buying' || value === 'selling');
              return (
                <button key={value} type="button" role="tab" aria-selected={filter === value} disabled={disabled} onClick={() => setFilter(value)}>
                  {filter === value && <motion.span layoutId="msg-filter-pill" className="msg-filters__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <span className="relative">{t(label)}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </header>

      <div className="msg-list__items">
        {isLoading && <ListSkeleton />}
        {isError && !data && <div className="p-4"><LoadingError onRetry={() => void refetch()} /></div>}
        {filtered?.length === 0 && (
          <div className="msg-empty">
            <MessageCircle size={22} aria-hidden="true" />
            <p className="msg-empty__title">{t(data?.length ? 'Aucune conversation trouvée.' : 'Aucun message pour le moment')}</p>
            <p>{t(data?.length ? 'Essayez une autre recherche ou un autre filtre.' : 'Vos échanges avec les vendeurs et acheteurs apparaîtront ici.')}</p>
          </div>
        )}
        <LayoutGroup id="msg-list">
          <AnimatePresence initial={false}>
            {filtered?.map((conversation, index) => {
              const unread = conversation.unreadCount > 0;
              const active = conversation.id === activeId;
              return (
                <motion.div key={conversation.id} layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.3, delay: Math.min(index, 8) * 0.03, ease: EASE } }} exit={{ opacity: 0 }}>
                  <Link to={`/messages/${conversation.id}`} className={`msg-row${unread ? ' is-unread' : ''}${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
                    {active && <motion.span layoutId="msg-row-active" className="msg-row__active" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                    <Avatar name={conversation.otherUserName} />
                    <div className="msg-row__body">
                      <div className="msg-row__line">
                        <strong>{conversation.otherUserName}</strong>
                        <time dateTime={conversation.lastMessageAt}>{listTime(conversation.lastMessageAt, lang)}</time>
                      </div>
                      <p className="msg-row__listing">{conversation.listingTitle}</p>
                      <div className="msg-row__line">
                        <p className="msg-row__preview">{conversation.lastMessage}</p>
                        {unread && <span className="msg-row__badge" aria-label={`${conversation.unreadCount} ${t('messages non lus')}`}>{conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}</span>}
                      </div>
                    </div>
                    <Thumb conversation={conversation} />
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </LayoutGroup>
      </div>
    </aside>
  );
}

/** Réponse à une offre, écrite par le serveur : elle se traduit, contrairement aux messages des utilisateurs. */
const OFFER_ANSWER = /^Offre (acceptée|refusée) : [\d\u00a0]+ DH$/;

type Pending = { key: number; body: string; failed: boolean };

function Thread({ id }: { id: number }) {
  const { goBack } = useGoBack('/messages');
  const t = useT();
  const lang = useLangStore((state) => state.lang);
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const seen = useRef<Set<number> | null>(null);
  const positioned = useRef(false);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['conversation', id], queryFn: () => getConversation(id), refetchInterval: 5000 });
  const send = useMutation({
    mutationFn: ({ text }: { text: string; key: number }) => sendMessage(id, text),
    onSuccess: (detail, { key }) => {
      // Le message envoyé remplace sa bulle « en cours » sans rejouer d'animation.
      detail.messages.forEach((message) => { if (message.mine) seen.current?.add(message.id); });
      queryClient.setQueryData(['conversation', id], detail);
      setPending((items) => items.filter((item) => item.key !== key));
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (_error, { key }) => setPending((items) => items.map((item) => (item.key === key ? { ...item, failed: true } : item)))
  });

  const [offering, setOffering] = useState(false);
  const answer = useMutation({
    mutationFn: ({ messageId, accept }: { messageId: number; accept: boolean }) => answerOffer(id, messageId, accept),
    onSuccess: (detail) => showDetail(detail),
    // Offre remplacée ou annonce vendue entre-temps : on affiche l'état à jour.
    onError: () => void refetch()
  });
  const showDetail = (detail: ConversationDetail) => {
    queryClient.setQueryData(['conversation', id], detail);
    void queryClient.invalidateQueries({ queryKey: ['conversations'] });
  };

  // Les messages déjà affichés au chargement n'ont pas d'animation d'entrée ; seuls les nouveaux en ont.
  const messages = data?.messages ?? [];
  if (data && seen.current === null) seen.current = new Set(messages.map((message) => message.id));

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (!positioned.current) {
      if (messages.length === 0 && !scroller.current) return;
      element.scrollTop = element.scrollHeight;
      positioned.current = true;
      return;
    }
    const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 160;
    if (nearBottom || pending.length > 0) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [messages.length, pending.length]);
  useEffect(() => {
    const element = scroller.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let lastHeight = element.clientHeight;
    const observer = new ResizeObserver(() => {
      const shrunk = element.clientHeight < lastHeight;
      const distance = element.scrollHeight - element.scrollTop - lastHeight;
      lastHeight = element.clientHeight;
      if (shrunk && distance < 160) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [data]);
  useEffect(() => { void queryClient.invalidateQueries({ queryKey: ['unread-count'] }); }, [messages.length, queryClient]);
  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  }, [body]);

  const submit = (text = body.trim()) => {
    if (!text) return;
    const key = Date.now();
    setPending((items) => [...items, { key, body: text, failed: false }]);
    setBody('');
    send.mutate({ text, key });
    textarea.current?.focus();
  };
  const retry = (item: Pending) => {
    setPending((items) => items.map((entry) => (entry.key === item.key ? { ...entry, failed: false } : entry)));
    send.mutate({ text: item.body, key: item.key });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  if (isLoading) return <div className="msg-thread"><ListSkeleton /></div>;
  if (isError || !data) return <div className="msg-thread p-6"><LoadingError onRetry={() => void refetch()} /></div>;
  const { conversation } = data;
  const closed = conversation.listingDeleted || conversation.listingStatus?.toLowerCase() === 'sold';
  const lastMine = [...messages].reverse().find((message) => message.mine);

  return (
    <section className="msg-thread" aria-label={`Conversation avec ${conversation.otherUserName}`}>
      <header className="msg-thread__head">
        <button type="button" onClick={goBack} className="msg-icon-btn lg:hidden" aria-label={t('Retour')}><ArrowLeft size={19} /></button>
        <Avatar name={conversation.otherUserName} size={38} />
        <div className="min-w-0 flex-1">
          <h2>{conversation.otherUserName}</h2>
          <p>{conversation.buyer === false ? 'Acheteur intéressé' : conversation.buyer === true ? 'Vendeur' : t('Conversation')}</p>
        </div>
        {!conversation.listingDeleted && (
          <Link to={`/listing/${conversation.listingId}`} className="msg-listing-chip">
            <Thumb conversation={conversation} className="msg-listing-chip__img" />
            <span className="min-w-0">
              <span className="msg-listing-chip__title">{conversation.listingTitle}</span>
              {conversation.listingPrice != null && <span className="msg-listing-chip__price">{formatMoney(conversation.listingPrice)}</span>}
            </span>
          </Link>
        )}
      </header>

      <div ref={scroller} className="msg-scroll">
        {closed && <p className="msg-system">{t(conversation.listingDeleted ? 'Cette annonce a été supprimée.' : 'Cette annonce est vendue.')}</p>}
        {messages.length === 0 && pending.length === 0 && <p className="msg-system">Écrivez le premier message à {conversation.otherUserName}.</p>}
        {messages.map((message: MessageItem, index) => {
          const previous = messages[index - 1];
          const next = messages[index + 1];
          const newDay = !previous || !sameDay(new Date(previous.createdAt), new Date(message.createdAt));
          const closeTo = (other?: MessageItem) => other && other.mine === message.mine && Math.abs(new Date(other.createdAt).getTime() - new Date(message.createdAt).getTime()) < 5 * 60000;
          const groupStart = newDay || !closeTo(previous);
          const groupEnd = !closeTo(next) || (next && !sameDay(new Date(next.createdAt), new Date(message.createdAt)));
          const fresh = seen.current ? !seen.current.has(message.id) : false;
          return (
            <div key={message.id} className="contents">
              {newDay && <div className="msg-day"><span>{dayLabel(message.createdAt, lang, t)}</span></div>}
              <motion.div
                className={`msg-bubble${message.mine ? ' is-mine' : ''}${groupStart ? ' is-start' : ''}${groupEnd ? ' is-end' : ''}`}
                initial={fresh ? { opacity: 0, y: 12, scale: 0.96 } : false}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 34 }}
              >
                {message.offerStatus && message.offerAmount != null ? (
                  <div className={`msg-offer is-${message.offerStatus.toLowerCase()}`}>
                    <span className="msg-offer__label"><HandCoins size={14} aria-hidden="true" /> <span>{message.mine ? 'Offre envoyée' : 'Offre reçue'}</span></span>
                    <strong>{formatMoney(message.offerAmount)}</strong>
                    <span className="msg-offer__status">{OFFER_LABELS[message.offerStatus]}</span>
                    {message.offerStatus === 'PENDING' && !message.mine && !closed && (
                      <div className="msg-offer__actions">
                        <button type="button" className="offer-btn offer-btn--main" disabled={answer.isPending} onClick={() => answer.mutate({ messageId: message.id, accept: true })}>Accepter</button>
                        <button type="button" className="offer-btn" disabled={answer.isPending} onClick={() => answer.mutate({ messageId: message.id, accept: false })}>Refuser</button>
                        <button type="button" className="offer-btn" disabled={answer.isPending} onClick={() => setOffering(true)}>Contre-offre</button>
                      </div>
                    )}
                  </div>
                ) : <p translate={OFFER_ANSWER.test(message.body) ? undefined : 'no'}>{message.body}</p>}
                {groupEnd && (
                  <span className="msg-meta">
                    <time dateTime={message.createdAt}>{clock(message.createdAt, lang)}</time>
                    {message.mine && message.id === lastMine?.id && (message.readAt ? <CheckCheck size={14} aria-label={t('Lu')} /> : <Check size={14} aria-label={t('Envoyé')} />)}
                  </span>
                )}
              </motion.div>
            </div>
          );
        })}
        <AnimatePresence initial={false}>
          {pending.map((item) => (
            <motion.div key={item.key} className={`msg-bubble is-mine is-start is-end is-pending${item.failed ? ' is-failed' : ''}`}
              initial={{ opacity: 0, y: 14, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 34 }}>
              <p translate="no">{item.body}</p>
              <span className="msg-meta">
                {item.failed
                  ? <button type="button" onClick={() => retry(item)} className="underline">{t("Échec de l'envoi.")} {t('Réessayer')}</button>
                  : <span className="msg-typing" aria-label={t('Envoi en cours…')}><i /><i /><i /></span>}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <footer className="msg-compose-wrap">
        {answer.isError && <p role="alert" className="pb-2 text-sm text-red-400">{offerError(answer.error)}</p>}
        {offering && !closed ? (
          <OfferForm price={conversation.listingPrice} submit={(amount) => makeOffer(id, amount)} onCancel={() => setOffering(false)}
            onDone={(detail) => { answer.reset(); setOffering(false); showDetail(detail); }} />
        ) : !closed && (
          <div className="msg-quick"><button type="button" onClick={() => setOffering(true)}><HandCoins size={14} aria-hidden="true" className="me-1.5 inline" /><span>{conversation.buyer === false ? 'Proposer un prix' : 'Faire une offre'}</span></button></div>
        )}
        <AnimatePresence initial={false}>
          {!body && messages.length < 2 && (
            <motion.div className="msg-quick" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22, ease: EASE }}>
              {['Est-ce toujours disponible ?', 'Dernier prix ?', 'Où peut-on voir le véhicule ?'].map((reply) => (
                <button key={reply} type="button" onClick={() => submit(t(reply))}>{t(reply)}</button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <form className="msg-compose" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <textarea ref={textarea} rows={1} value={body} onChange={(event) => setBody(event.target.value)} onKeyDown={onKeyDown} maxLength={2000}
            placeholder={t('Écrivez un message…')} aria-label={t('Écrivez un message…')} />
          <motion.button type="submit" disabled={!body.trim()} aria-label={t('Envoyer')}
            animate={{ scale: body.trim() ? 1 : 0.86, opacity: body.trim() ? 1 : 0.45 }} whileTap={{ scale: 0.88 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
            <ArrowUp size={18} strokeWidth={2.4} />
          </motion.button>
        </form>
        <p className="msg-hint">Entrée pour envoyer · Maj + Entrée pour aller à la ligne</p>
      </footer>
    </section>
  );
}

/**
 * Sur mobile, une conversation ouverte passe en plein écran et suit la zone visible
 * (visualViewport) : le clavier et la barre du bas ne masquent plus la zone de saisie.
 */
function useMobileThreadViewport(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const query = window.matchMedia('(max-width: 1023px)');
    const viewport = window.visualViewport;
    const update = () => {
      root.style.setProperty('--vvh', `${Math.round(viewport ? viewport.height : window.innerHeight)}px`);
      root.style.setProperty('--vv-top', `${Math.round(viewport ? viewport.offsetTop : 0)}px`);
      root.classList.toggle('msg-thread-open', query.matches);
    };
    update();
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    query.addEventListener('change', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      query.removeEventListener('change', update);
      root.classList.remove('msg-thread-open');
      root.style.removeProperty('--vvh');
      root.style.removeProperty('--vv-top');
    };
  }, [active]);
}

function MessagesWorkspace() {
  const raw = useParams().id;
  const id = raw ? Number(raw) : null;
  const valid = id !== null && Number.isFinite(id) && id > 0;
  useMobileThreadViewport(valid);
  return (
    <div className={`msg-workspace${valid ? ' has-thread' : ''}`}>
      <ConversationList activeId={valid ? id : null} />
      {valid ? <Thread key={id} id={id} /> : (
        <div className="msg-placeholder" aria-hidden="true">
          <MessageCircle size={26} />
          <p>Choisissez une conversation</p>
        </div>
      )}
    </div>
  );
}

export const MessagesPage = MessagesWorkspace;
export const MessageThreadPage = MessagesWorkspace;
