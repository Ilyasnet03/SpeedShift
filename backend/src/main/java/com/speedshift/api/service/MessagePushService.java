package com.speedshift.api.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.entity.PushSubscription;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.PushSubscriptionRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Prévient les navigateurs du destinataire quand un message arrive.
 * La base n'est lue qu'au moment d'un message : rien ne l'interroge régulièrement.
 */
@Service
public class MessagePushService {

    private static final Logger log = LoggerFactory.getLogger(MessagePushService.class);
    static final int MAX_DEVICES = 10;
    private static final int MAX_BODY = 160;
    /** Services de notification des navigateurs. Toute autre adresse ferait appeler un serveur choisi par l'utilisateur. */
    private static final Set<String> HOSTS = Set.of("fcm.googleapis.com", "jmt17.google.com", "web.push.apple.com",
        "updates.push.services.mozilla.com");
    private static final List<String> HOST_SUFFIXES = List.of(".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com");
    private static final Map<String, String> TITLES = Map.of(
        "fr", "Nouveau message de ", "en", "New message from ", "ar", "رسالة جديدة من ");

    private final PushSubscriptionRepository subscriptions;
    private final UserRepository users;
    private final WebPushSender sender;
    private final ObjectMapper json = new ObjectMapper();
    /** File bornée : si un service de notification ne répond plus, l'envoi des messages n'est jamais ralenti. */
    private final ThreadPoolExecutor background = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS, new LinkedBlockingQueue<>(500),
        task -> {
            Thread thread = new Thread(task, "message-push");
            thread.setDaemon(true);
            return thread;
        },
        (task, executor) -> log.warn("Notification abandonnée : trop d'envois en attente"));

    public MessagePushService(PushSubscriptionRepository subscriptions, UserRepository users, WebPushSender sender) {
        this.subscriptions = subscriptions;
        this.users = users;
        this.sender = sender;
    }

    public String publicKey() {
        return sender.publicKey();
    }

    /** Enregistre ce navigateur pour ce compte. S'il servait à un autre compte, il change de propriétaire. */
    @Transactional
    public void subscribe(User user, String endpoint, String p256dh, String auth, String lang) {
        if (!sender.enabled()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Les notifications ne sont pas disponibles.");
        }
        requireValid(endpoint, p256dh, auth);
        PushSubscription subscription = subscriptions.findByEndpoint(endpoint).orElseGet(PushSubscription::new);
        subscription.setUserId(user.getId());
        subscription.setEndpoint(endpoint);
        subscription.setP256dh(p256dh);
        subscription.setAuth(auth);
        subscription.setLang(TITLES.containsKey(lang) ? lang : "fr");
        subscription.setUpdatedAt(Instant.now());
        subscriptions.saveAndFlush(subscription);
        List<PushSubscription> devices = subscriptions.findByUserIdOrderByUpdatedAtDesc(user.getId());
        if (devices.size() > MAX_DEVICES) subscriptions.deleteAll(devices.subList(MAX_DEVICES, devices.size()));
    }

    public void unsubscribe(User user, String endpoint) {
        subscriptions.deleteByEndpointAndUserId(endpoint, user.getId());
    }

    /** À appeler dans la transaction qui enregistre le message ; l'envoi part après sa validation. */
    public void messageSent(Long conversationId, User from, Long recipientId, java.util.function.Function<String, String> text) {
        if (!sender.enabled()) return;
        List<PushSubscription> devices = subscriptions.findByUserIdOrderByUpdatedAtDesc(recipientId);
        if (devices.isEmpty()) return;
        User recipient = users.findById(recipientId).orElse(null);
        if (recipient == null || !recipient.isEnabled()) return;
        // Mot de passe réinitialisé ou sessions fermées depuis : ces navigateurs ne sont plus connectés au compte.
        Instant validAfter = recipient.getTokensValidAfter();
        List<PushSubscription> active = devices.stream()
            .filter(device -> validAfter == null || !device.getUpdatedAt().isBefore(validAfter)).toList();
        String name = displayName(from);
        afterCommit(() -> active.forEach(device -> background.execute(() -> deliver(device, conversationId, name, text.apply(device.getLang())))));
    }

    private void deliver(PushSubscription device, Long conversationId, String name, String text) {
        try {
            byte[] payload = payload(device.getLang(), conversationId, name, text);
            if (!sender.send(device.getEndpoint(), device.getP256dh(), device.getAuth(), payload, "conversation-" + conversationId)) {
                subscriptions.deleteByEndpoint(device.getEndpoint());
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        } catch (Exception exception) {
            log.warn("Échec de l'envoi d'une notification de message : {}", exception.toString());
        }
    }

    private byte[] payload(String lang, Long conversationId, String name, String text) throws JsonProcessingException {
        String body = text;
        if (body.codePointCount(0, body.length()) > MAX_BODY) {
            body = body.substring(0, body.offsetByCodePoints(0, MAX_BODY - 1)) + "…";
        }
        return json.writeValueAsString(Map.of(
            "title", TITLES.getOrDefault(lang, TITLES.get("fr")) + name,
            "body", body,
            "lang", lang,
            "conversationId", conversationId,
            "url", "/messages/" + conversationId)).getBytes(StandardCharsets.UTF_8);
    }

    /** Même format que la messagerie : prénom et initiale du nom. */
    private static String displayName(User user) {
        String first = user.getFirstName() == null ? "" : user.getFirstName().trim();
        String last = user.getLastName() == null || user.getLastName().isBlank() ? "" : " " + user.getLastName().trim().charAt(0) + ".";
        String name = first + last;
        if (name.isBlank()) return "SpeedShift";
        return name.length() > 60 ? name.substring(0, 60) : name;
    }

    private static void requireValid(String endpoint, String p256dh, String auth) {
        try {
            URI uri = URI.create(endpoint);
            String host = uri.getHost();
            boolean known = host != null && (HOSTS.contains(host) || HOST_SUFFIXES.stream().anyMatch(host::endsWith));
            if (!"https".equals(uri.getScheme()) || !known || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) {
                throw new IllegalArgumentException("endpoint");
            }
            WebPushCrypto.publicKey(WebPushCrypto.decode(p256dh));
            if (WebPushCrypto.decode(auth).length != 16) throw new IllegalArgumentException("auth");
        } catch (IllegalArgumentException | GeneralSecurityException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Abonnement aux notifications invalide.");
        }
    }

    private static void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    @PreDestroy
    void stop() {
        background.shutdown();
    }
}
