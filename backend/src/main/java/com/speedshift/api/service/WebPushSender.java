package com.speedshift.api.service;

import io.jsonwebtoken.Jwts;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

/**
 * Envoie une notification au service du navigateur (Google, Apple, Mozilla ou Microsoft).
 * Sans clés VAPID valides, les notifications sont simplement désactivées : le reste du site fonctionne.
 */
@Component
public class WebPushSender {

    private static final Logger log = LoggerFactory.getLogger(WebPushSender.class);
    private static final Duration KEEP = Duration.ofDays(1);

    private final String publicKey;
    private final ECPrivateKey privateKey;
    private final String subject;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public WebPushSender(@Value("${app.push.public-key:}") String publicKey, @Value("${app.push.private-key:}") String privateKey,
                         @Value("${app.push.subject:https://speedshift.ma}") String subject) {
        ECPrivateKey key = null;
        if (publicKey.isBlank() || privateKey.isBlank()) {
            log.info("Notifications de messages désactivées : VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY ne sont pas définies.");
        } else {
            try {
                key = matchingKey(publicKey, privateKey);
            } catch (GeneralSecurityException | IllegalArgumentException exception) {
                log.error("Notifications de messages désactivées : clés VAPID invalides ou qui ne vont pas ensemble.");
            }
        }
        this.privateKey = key;
        this.publicKey = key == null ? null : publicKey.trim();
        this.subject = subject;
    }

    /** Clé à donner au navigateur, ou null si les notifications sont désactivées. */
    public String publicKey() {
        return publicKey;
    }

    public boolean enabled() {
        return privateKey != null;
    }

    /** @return false si l'abonnement n'existe plus et doit être oublié */
    public boolean send(String endpoint, String p256dh, String auth, byte[] payload, String topic)
        throws GeneralSecurityException, IOException, InterruptedException {
        URI uri = URI.create(endpoint);
        HttpRequest request = HttpRequest.newBuilder(uri)
            .timeout(Duration.ofSeconds(10))
            .header("Authorization", "vapid t=" + token(uri) + ", k=" + publicKey)
            .header("Content-Encoding", "aes128gcm")
            .header("Content-Type", "application/octet-stream")
            .header("TTL", String.valueOf(KEEP.toSeconds()))
            .header("Urgency", "high")
            // Appareil éteint : seul le dernier message de la conversation est gardé.
            .header("Topic", topic)
            .POST(HttpRequest.BodyPublishers.ofByteArray(WebPushCrypto.encrypt(payload, p256dh, auth)))
            .build();
        int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        if (status == 404 || status == 410) return false;
        if (status >= 300) log.warn("Notification refusée par {} : HTTP {}", uri.getHost(), status);
        return true;
    }

    @SuppressWarnings("deprecation") // « aud » doit être un texte simple : certains services refusent une liste.
    String token(URI endpoint) {
        return Jwts.builder()
            .audience().single("https://" + endpoint.getHost())
            .expiration(Date.from(Instant.now().plus(Duration.ofHours(12))))
            .subject(subject)
            .signWith(privateKey, Jwts.SIG.ES256)
            .compact();
    }

    private static ECPrivateKey matchingKey(String publicKey, String privateKey) throws GeneralSecurityException {
        ECPublicKey publicPart = WebPushCrypto.publicKey(WebPushCrypto.decode(publicKey));
        ECPrivateKey privatePart = WebPushCrypto.privateKey(WebPushCrypto.decode(privateKey));
        Signature signature = Signature.getInstance("SHA256withECDSA");
        signature.initSign(privatePart);
        signature.update((byte) 1);
        byte[] signed = signature.sign();
        signature.initVerify(publicPart);
        signature.update((byte) 1);
        if (!signature.verify(signed)) throw new GeneralSecurityException("Paire de clés incohérente");
        return privatePart;
    }
}
