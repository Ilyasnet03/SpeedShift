package com.speedshift.api.dto;

import java.time.Instant;
import java.util.List;

public class SubscriptionDtos {

    /**
     * currentPlan : FREE, PREMIUM, PRO ou PRO_PLUS (offre active la plus haute).
     * listingLimit : nombre maximal d'annonces actives, null si illimité.
     */
    public record SubscriptionInfoResponse(
        boolean isPremium,
        Instant premiumUntil,
        double pricePerMonth,
        String currentPlan,
        Instant currentPlanUntil,
        Integer listingLimit,
        long activeListings,
        List<String> benefits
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
