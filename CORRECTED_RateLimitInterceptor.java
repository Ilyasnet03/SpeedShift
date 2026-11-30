package com.speedshift.api.security;

import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.method.HandlerMethod;
import org.springframework.http.HttpStatus;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * ✅ FAILLE #5 FIXÉE: Interceptor pour implémenter le rate limiting
 * Vérifie l'annotation @RateLimit sur les méthodes de contrôleur
 */
@Component
public class RateLimitInterceptor implements HandlerInterceptor {

    private final Map<String, Queue<Long>> requestTimestamps = new ConcurrentHashMap<>();

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {

        if (handler instanceof HandlerMethod) {
            HandlerMethod method = (HandlerMethod) handler;
            RateLimit rateLimit = method.getMethodAnnotation(RateLimit.class);

            if (rateLimit != null) {
                String userKey = extractUserKey(request);
                String endpoint = request.getRequestURI();
                String key = userKey + ":" + endpoint;

                long now = System.currentTimeMillis();
                Queue<Long> timestamps = requestTimestamps.computeIfAbsent(key, k -> new LinkedList<>());

                // Nettoyer les requêtes > 1 minute
                while (!timestamps.isEmpty() && now - timestamps.peek() > 60000) {
                    timestamps.poll();
                }

                // Vérifier la limite
                if (timestamps.size() >= rateLimit.requestsPerMinute()) {
                    response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                    response.setContentType("application/json");
                    response.getWriter().write("{\"error\": \"Trop de requêtes. Veuillez réessayer dans une minute.\"}");
                    return false;
                }

                // Enregistrer la requête
                timestamps.add(now);
            }
        }

        return true;
    }

    /**
     * Extraire une clé utilisateur unique (token ou IP)
     */
    private String extractUserKey(HttpServletRequest request) {
        String auth = request.getHeader("Authorization");
        if (auth != null && !auth.isEmpty()) {
            return auth.hashCode() + "";
        }
        return request.getRemoteAddr();
    }
}
