import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getConversations } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useUnreadCount } from '../features';
import { useLangStore } from '../lib/i18n';
import { enableMessageNotifications, syncPush, usePushAvailable } from '../lib/push';
import { Avatar } from '../pages/Messages';

const TOAST_MS = 6000;
const PROMPT_DELAY_MS = 4000;

type Toast = { id: number; name: string; listing: string; body: string; target: string };

/**
 * Surveille les messages non lus : petite carte animée dans l'app.
 * Quand le site n'est pas à l'écran, c'est le serveur qui prévient (voir lib/push.ts).
 */
export function MessageNotifier() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const previousCount = useRef<number | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [paused, setPaused] = useState(false);
  const [promptReady, setPromptReady] = useState(false);
  const [dismissedPrompt, setDismissedPrompt] = useState(() => sessionStorage.getItem('notif-prompt-dismissed') === '1');
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const pushAvailable = usePushAvailable();
  const lang = useLangStore((state) => state.lang);
  const email = user?.email;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    if (dismissedPrompt) sessionStorage.setItem('notif-prompt-dismissed', '1');
  }, [dismissedPrompt]);

  useEffect(() => {
    const timer = window.setTimeout(() => setPromptReady(true), PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!('Notification' in window)) return;
    const sync = () => setPermission(Notification.permission);
    window.addEventListener('focus', sync);
    window.addEventListener('click', sync);
    return () => { window.removeEventListener('focus', sync); window.removeEventListener('click', sync); };
  }, []);

  useEffect(() => { if (email) void syncPush(); }, [email, lang, permission]);

  // Site à l'écran : le service worker transmet le nouveau message au lieu d'afficher une notification.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const refresh = (event: MessageEvent) => {
      if (event.data?.type !== 'NEW_MESSAGE') return;
      void queryClient.invalidateQueries({ queryKey: ['unread-count'] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['conversation'] });
    };
    navigator.serviceWorker.addEventListener('message', refresh);
    return () => navigator.serviceWorker.removeEventListener('message', refresh);
  }, [queryClient]);

  useEffect(() => {
    if (!toast || paused) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast, paused]);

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
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      const conversations = await getConversations().catch(() => []);
      if (cancelled) return;
      const latest = conversations
        .filter((conversation) => conversation.unreadCount > 0)
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())[0];
      const target = latest ? `/messages/${latest.id}` : '/messages';

      // Pas de carte si la conversation est déjà ouverte à l'écran.
      if (!document.hidden && pathRef.current !== target) {
        setToast({ id: Date.now(), name: latest?.otherUserName ?? 'SpeedShift', listing: latest?.listingTitle ?? '', body: latest?.lastMessage ?? 'Vous avez reçu un nouveau message.', target });
      }
    })();
    return () => { cancelled = true; };
  }, [user, unread?.count, queryClient]);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = unread?.count ? `(${unread.count}) ${base}` : base;
  }, [unread?.count]);

  const showPrompt = Boolean(user) && pushAvailable && promptReady && !toast && permission === 'default' && !dismissedPrompt;

  return (
    <div className="notice-stack above-bottom-navigation" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            className="notice-card notice-card--message"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.1, right: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.x > 80) setToast(null); }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <button type="button" className="notice-card__main" onClick={() => { setToast(null); navigate(toast.target); }}>
              <Avatar name={toast.name} size={38} />
              <span className="min-w-0 flex-1 text-left">
                <span className="notice-card__title">{toast.name}</span>
                {toast.listing && <span className="notice-card__meta">{toast.listing}</span>}
                <span className="notice-card__body">{toast.body}</span>
              </span>
            </button>
            <button type="button" className="notice-card__close" aria-label="Fermer" onClick={() => setToast(null)}><X size={15} /></button>
            <motion.span
              key={`${toast.id}-${paused}`}
              className="notice-card__timer"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: paused ? 1 : 0 }}
              transition={{ duration: paused ? 0 : TOAST_MS / 1000, ease: 'linear' }}
            />
          </motion.div>
        )}
        {showPrompt && (
          <motion.div
            key="prompt"
            role="dialog"
            aria-label="Notifications de messages"
            className="notice-card"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="flex gap-3 p-4">
              <motion.span className="notice-card__icon" initial={{ rotate: 0 }} animate={{ rotate: [0, -14, 12, -8, 6, 0] }} transition={{ delay: 0.35, duration: 0.7 }}>
                <BellRing size={17} />
              </motion.span>
              <div className="min-w-0 flex-1">
                <p className="notice-card__title">Ne ratez aucune réponse</p>
                <p className="notice-card__body !line-clamp-none">Recevez une alerte quand un acheteur ou un vendeur vous écrit.</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => void enableMessageNotifications().then(setPermission)} className="notice-btn notice-btn--primary">Activer</button>
                  <button type="button" onClick={() => setDismissedPrompt(true)} className="notice-btn">Plus tard</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
