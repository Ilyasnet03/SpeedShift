package com.speedshift.api.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RateLimitTest {

    private static class MutableClock extends Clock {
        final AtomicLong millis = new AtomicLong(1_000_000);
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(millis.get()); }
        @Override public long millis() { return millis.get(); }
    }

    @Test
    void blocksAfterLimitAndResetsAfterWindow() {
        MutableClock clock = new MutableClock();
        RateLimiter limiter = new RateLimiter(clock);
        for (int i = 0; i < 3; i++) {
            assertEquals(0, limiter.tryAcquire("k", 3, Duration.ofMinutes(1)));
        }
        long retry = limiter.tryAcquire("k", 3, Duration.ofMinutes(1));
        assertTrue(retry > 0 && retry <= 60, "retry=" + retry);
        assertEquals(0, limiter.tryAcquire("other", 3, Duration.ofMinutes(1)));

        clock.millis.addAndGet(Duration.ofMinutes(1).toMillis());
        assertEquals(0, limiter.tryAcquire("k", 3, Duration.ofMinutes(1)));
    }

    @Test
    void purgeRemovesExpiredWindows() {
        MutableClock clock = new MutableClock();
        RateLimiter limiter = new RateLimiter(clock);
        limiter.tryAcquire("a", 1, Duration.ofSeconds(10));
        limiter.tryAcquire("b", 1, Duration.ofHours(1));
        clock.millis.addAndGet(Duration.ofSeconds(11).toMillis());
        limiter.purgeExpired();
        assertEquals(1, limiter.size());
    }

    @Test
    void filterReturns429OnLoginAfterTenAttemptsFromSameIp() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(new RateLimiter(), true);
        for (int i = 0; i < 10; i++) {
            MockHttpServletResponse ok = run(filter, "POST", "/api/auth/login", "1.2.3.4");
            assertEquals(200, ok.getStatus());
        }
        MockHttpServletResponse blocked = run(filter, "POST", "/api/auth/login", "1.2.3.4");
        assertEquals(429, blocked.getStatus());
        assertNotNull(blocked.getHeader("Retry-After"));
        assertTrue(blocked.getContentAsString().contains("Trop de tentatives"));

        assertEquals(200, run(filter, "POST", "/api/auth/login", "5.6.7.8").getStatus());
        assertEquals(200, run(filter, "GET", "/api/listings", "1.2.3.4").getStatus());
    }

    @Test
    void filterDoesNothingWhenDisabled() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(new RateLimiter(), false);
        for (int i = 0; i < 20; i++) {
            assertEquals(200, run(filter, "POST", "/api/auth/register", "1.2.3.4").getStatus());
        }
    }

    @Test
    void clientIpPrefersCloudflareHeaderThenForwardedFor() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.1");
        assertEquals("10.0.0.1", RateLimitFilter.clientIp(request));
        request.addHeader("X-Forwarded-For", "9.9.9.9, 10.0.0.2");
        assertEquals("9.9.9.9", RateLimitFilter.clientIp(request));
        request.addHeader("CF-Connecting-IP", "8.8.8.8");
        assertEquals("8.8.8.8", RateLimitFilter.clientIp(request));
    }

    @Test
    void trackingRoutesAreSilentlyIgnoredBeyondTheirLimit() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(new RateLimiter(), true);
        for (int i = 0; i < 30; i++) {
            assertEquals(200, run(filter, "POST", "/api/listings/42/events", "1.2.3.4").getStatus());
        }
        // Au-delà : 204 sans passer au contrôleur (rien n'est enregistré), pas d'erreur côté visiteur.
        assertEquals(204, run(filter, "POST", "/api/listings/42/events", "1.2.3.4").getStatus());
        assertEquals(200, run(filter, "POST", "/api/listings/43/events", "1.2.3.4").getStatus());
        assertEquals(200, run(filter, "POST", "/api/listings/42/events", "5.6.7.8").getStatus());
    }

    @Test
    void visitsAreLimitedPerIp() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(new RateLimiter(), true);
        for (int i = 0; i < 600; i++) {
            assertEquals(200, run(filter, "POST", "/api/public/visits", "1.2.3.4").getStatus());
        }
        assertEquals(204, run(filter, "POST", "/api/public/visits", "1.2.3.4").getStatus());
    }

    @Test
    void proxyHeadersAreIgnoredWhenNotTrusted() {
        new RateLimitFilter(new RateLimiter(), true, false);
        try {
            MockHttpServletRequest request = new MockHttpServletRequest();
            request.setRemoteAddr("10.0.0.1");
            request.addHeader("CF-Connecting-IP", "8.8.8.8");
            request.addHeader("X-Forwarded-For", "9.9.9.9");
            assertEquals("10.0.0.1", RateLimitFilter.clientIp(request));
        } finally {
            new RateLimitFilter(new RateLimiter(), true, true);
        }
    }

    @Test
    void actionLimiterBlocksAnAccountBeyondItsLimit() {
        ActionLimiter limiter = new ActionLimiter(new RateLimiter(), true);
        com.speedshift.api.entity.User spammer = com.speedshift.api.entity.User.builder().id(7L).build();
        com.speedshift.api.entity.User other = com.speedshift.api.entity.User.builder().id(8L).build();
        for (int i = 0; i < 30; i++) limiter.check(spammer, ActionLimiter.Action.MESSAGE);
        var error = org.junit.jupiter.api.Assertions.assertThrows(org.springframework.web.server.ResponseStatusException.class,
            () -> limiter.check(spammer, ActionLimiter.Action.MESSAGE));
        assertEquals(429, error.getStatusCode().value());
        limiter.check(other, ActionLimiter.Action.MESSAGE);
        limiter.check(spammer, ActionLimiter.Action.REPORT);
    }

    private static MockHttpServletResponse run(RateLimitFilter filter, String method, String uri, String ip) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        request.addHeader("CF-Connecting-IP", ip);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request, response, chain);
        if (response.getStatus() == 200) assertNotNull(chain.getRequest());
        else assertNull(chain.getRequest());
        return response;
    }
}
