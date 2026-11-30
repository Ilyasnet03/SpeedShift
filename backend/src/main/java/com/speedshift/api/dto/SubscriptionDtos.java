package com.speedshift.api.dto;

import java.time.Instant;

public class SubscriptionDtos {

    public record SubscriptionInfoResponse(
        boolean isPremium,
        Instant premiumUntil,
        double pricePerMonth,
        String... benefits
    ) {}

    public record SubscribeRequest(
        int monthCount
    ) {}

    public record SubscriptionResponse(
        boolean success,
        Instant premiumUntil,
        String message
    ) {}

    public record CheckoutSessionRequest(
        int monthCount
    ) {}

    public record CheckoutSessionResponse(
        String sessionId,
        String checkoutUrl
    ) {}
}
