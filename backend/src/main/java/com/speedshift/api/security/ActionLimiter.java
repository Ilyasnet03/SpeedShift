package com.speedshift.api.security;

import com.speedshift.api.entity.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;

/**
 * Limites par compte sur les actions qu'un utilisateur connecté peut répéter pour inonder
 * les autres (messages, signalements, avis) ou les administrateurs (demandes de boost, d'abonnement).
 * Complète le {@link RateLimitFilter}, qui limite par adresse IP avant l'authentification.
 */
@Component
public class ActionLimiter {

    public enum Action {
        MESSAGE(30, Duration.ofHours(1), "Trop de messages envoyés. Réessayez dans une heure."),
        CONVERSATION(10, Duration.ofHours(1), "Trop de nouvelles conversations. Réessayez dans une heure."),
        REPORT(10, Duration.ofHours(1), "Trop de signalements envoyés. Réessayez dans une heure."),
        REVIEW(10, Duration.ofHours(1), "Trop d'avis publiés. Réessayez dans une heure."),
        ADMIN_REQUEST(10, Duration.ofHours(1), "Trop de demandes envoyées. Réessayez dans une heure."),
        /** Chaque rédaction est facturée par Google. */
        AI_TEXT(10, Duration.ofDays(1), "Vous avez atteint la limite de 10 rédactions par jour. Réessayez demain.");

        final int limit;
        final Duration window;
        final String message;

        Action(int limit, Duration window, String message) {
            this.limit = limit;
            this.window = window;
            this.message = message;
        }
    }

    private final RateLimiter rateLimiter;
    private final boolean enabled;

    public ActionLimiter(RateLimiter rateLimiter, @Value("${app.rate-limit.enabled:true}") boolean enabled) {
        this.rateLimiter = rateLimiter;
        this.enabled = enabled;
    }

    /** Enregistre l'action ; 429 si le compte a dépassé sa limite sur la fenêtre. */
    public void check(User user, Action action) {
        if (!enabled || user == null || user.getId() == null) return;
        if (rateLimiter.tryAcquire("user:" + user.getId() + ":" + action.name(), action.limit, action.window) > 0) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, action.message);
        }
    }
}
