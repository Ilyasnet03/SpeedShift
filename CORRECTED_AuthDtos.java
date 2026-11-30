package com.speedshift.api.dto;

import java.time.Instant;

public class AuthDtos {

    // ✅ FAILLE #6 FIXÉE: Retiré premiumUntil et unreadNotifications
    public record AuthResponse(
        String accessToken,
        String refreshToken,
        String email,
        String firstName,
        String lastName,
        String role,
        boolean isPremium
        // ❌ premiumUntil retiré (trop sensible)
        // ❌ unreadNotifications retiré (récupérer via endpoint séparé)
    ) {}

    public record LoginRequest(
        String email,
        String password
    ) {}

    public record RefreshTokenRequest(
        String refreshToken
    ) {}
}
