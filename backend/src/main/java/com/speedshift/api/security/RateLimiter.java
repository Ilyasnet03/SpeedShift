package com.speedshift.api.security;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limiteur de débit en mémoire, par fenêtre fixe.
 *
 * Suffisant pour une seule instance de l'API (Render gratuit). Avec plusieurs instances,
 * chaque instance compte de son côté : il faudrait alors un stockage partagé (Redis).
 */
@Component
public class RateLimiter {

    private record Window(long startedAtMs, long durationMs, int count) {}

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;

    public RateLimiter() {
        this(Clock.systemUTC());
    }

    RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /**
     * Enregistre une tentative pour la clé et indique si elle est autorisée.
     *
     * @return 0 si la tentative est autorisée, sinon le nombre de secondes avant la prochaine fenêtre
     */
    public long tryAcquire(String key, int limit, Duration window) {
        long now = clock.millis();
        long durationMs = window.toMillis();
        Window updated = windows.compute(key, (ignored, current) -> {
            if (current == null || now - current.startedAtMs() >= current.durationMs()) {
                return new Window(now, durationMs, 1);
            }
            return new Window(current.startedAtMs(), current.durationMs(), current.count() + 1);
        });
        if (updated.count() <= limit) {
            return 0;
        }
        long remainingMs = updated.startedAtMs() + updated.durationMs() - now;
        return Math.max(1, (remainingMs + 999) / 1000);
    }

    /** Supprime les fenêtres expirées pour que la mémoire ne grossisse pas indéfiniment. */
    @Scheduled(fixedDelay = 600_000)
    public void purgeExpired() {
        long now = clock.millis();
        windows.entrySet().removeIf(entry -> now - entry.getValue().startedAtMs() >= entry.getValue().durationMs());
    }

    int size() {
        return windows.size();
    }
}
