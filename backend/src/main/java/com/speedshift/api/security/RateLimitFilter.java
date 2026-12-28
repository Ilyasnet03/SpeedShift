package com.speedshift.api.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Limite, par adresse IP, les routes sensibles aux abus : authentification
 * (force brute, envoi massif d'e-mails) et envoi d'images.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {

    record Rule(int limit, Duration window) {}

    static final Map<String, Rule> RULES = Map.of(
        "/api/auth/login", new Rule(10, Duration.ofMinutes(15)),
        "/api/auth/register", new Rule(5, Duration.ofHours(1)),
        "/api/auth/verify-email", new Rule(10, Duration.ofMinutes(15)),
        "/api/auth/resend-code", new Rule(5, Duration.ofHours(1)),
        "/api/auth/forgot-password", new Rule(5, Duration.ofHours(1)),
        "/api/auth/reset-password", new Rule(10, Duration.ofMinutes(15)),
        "/api/uploads", new Rule(60, Duration.ofHours(1))
    );

    /**
     * Routes publiques de mesure d'audience (visites, temps actif, clics WhatsApp / appel / partage).
     * Au-delà de la limite, la requête est acceptée (204) mais rien n'est enregistré : les compteurs
     * des vendeurs et l'analytics restent fiables et la base ne grossit pas, sans erreur pour le visiteur.
     * Limites larges : au Maroc, beaucoup d'abonnés mobiles partagent la même adresse IP (CGNAT).
     */
    record QuietRule(Pattern path, int limit, Duration window) {}

    static final List<QuietRule> QUIET_RULES = List.of(
        new QuietRule(Pattern.compile("/api/public/visits"), 600, Duration.ofHours(1)),
        // Un envoi à chaque fois qu'un onglet est masqué ou fermé (les anciennes versions du site : toutes les 15 s).
        new QuietRule(Pattern.compile("/api/public/heartbeat"), 2400, Duration.ofHours(1)),
        new QuietRule(Pattern.compile("/api/listings/\\d+/events"), 30, Duration.ofHours(1))
    );

    private static volatile boolean trustProxyHeaders = true;

    private final RateLimiter rateLimiter;
    private final boolean enabled;

    public RateLimitFilter(RateLimiter rateLimiter, boolean enabled) {
        this(rateLimiter, enabled, true);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public RateLimitFilter(RateLimiter rateLimiter, @Value("${app.rate-limit.enabled:true}") boolean enabled,
                           @Value("${app.trust-proxy-headers:true}") boolean trustProxy) {
        this.rateLimiter = rateLimiter;
        this.enabled = enabled;
        trustProxyHeaders = trustProxy;
    }

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        if (!enabled || !"POST".equalsIgnoreCase(request.getMethod())) return true;
        String path = request.getRequestURI();
        return !RULES.containsKey(path) && quietRule(path) == null;
    }

    static QuietRule quietRule(String path) {
        for (QuietRule rule : QUIET_RULES) {
            if (rule.path().matcher(path).matches()) return rule;
        }
        return null;
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        Rule rule = RULES.get(path);
        if (rule == null) {
            QuietRule quiet = quietRule(path);
            if (rateLimiter.tryAcquire("ip:" + clientIp(request) + ":" + path, quiet.limit(), quiet.window()) > 0) {
                response.setStatus(HttpServletResponse.SC_NO_CONTENT);
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }
        long retryAfter = rateLimiter.tryAcquire("ip:" + clientIp(request) + ":" + path, rule.limit(), rule.window());
        if (retryAfter > 0) {
            reject(response, retryAfter);
            return;
        }
        filterChain.doFilter(request, response);
    }

    static void reject(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        response.setStatus(429);
        response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        long minutes = Math.max(1, (retryAfterSeconds + 59) / 60);
        response.getWriter().write("{\"status\":429,\"message\":\"Trop de tentatives. Réessayez dans " + minutes + " minute(s).\"}");
    }

    /**
     * Adresse du client. Render passe par Cloudflare, qui écrase toujours CF-Connecting-IP avec la vraie
     * adresse ; à défaut, on prend le premier maillon de X-Forwarded-For.
     * Ces en-têtes sont falsifiables quand l'API n'est pas derrière un proxy qui les réécrit :
     * dans ce cas, mettre {@code TRUST_PROXY_HEADERS=false} pour n'utiliser que l'adresse de connexion.
     */
    public static String clientIp(HttpServletRequest request) {
        if (!trustProxyHeaders) return request.getRemoteAddr();
        String cloudflare = request.getHeader("CF-Connecting-IP");
        if (cloudflare != null && !cloudflare.isBlank()) return cloudflare.trim();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
