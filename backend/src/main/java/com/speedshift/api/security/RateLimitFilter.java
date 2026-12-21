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
import java.util.Map;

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

    private final RateLimiter rateLimiter;
    private final boolean enabled;

    public RateLimitFilter(RateLimiter rateLimiter, @Value("${app.rate-limit.enabled:true}") boolean enabled) {
        this.rateLimiter = rateLimiter;
        this.enabled = enabled;
    }

    @Override
    protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
        return !enabled || !"POST".equalsIgnoreCase(request.getMethod()) || !RULES.containsKey(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        Rule rule = RULES.get(path);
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
     * Adresse du client. Render passe par Cloudflare, qui renseigne CF-Connecting-IP et
     * True-Client-IP ; à défaut, on prend le premier maillon de X-Forwarded-For.
     */
    public static String clientIp(HttpServletRequest request) {
        for (String header : new String[] {"CF-Connecting-IP", "True-Client-IP"}) {
            String value = request.getHeader(header);
            if (value != null && !value.isBlank()) return value.trim();
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
