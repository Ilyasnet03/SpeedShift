package com.speedshift.api.service;

import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.Role;
import com.speedshift.api.entity.User.SubscriptionPlan;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class SubscriptionPlansTest {

    private final Instant now = Instant.now();
    private final Instant later = now.plus(10, ChronoUnit.DAYS);

    @Test
    void listingLimitFollowsTheActivePlan() {
        assertEquals(3, SubscriptionPlans.listingLimit(user(), now));
        assertEquals(6, SubscriptionPlans.listingLimit(withPremium(user()), now));
        assertEquals(12, SubscriptionPlans.listingLimit(withPro(user(), SubscriptionPlan.PRO), now));
        assertNull(SubscriptionPlans.listingLimit(withPro(user(), SubscriptionPlan.PRO_PLUS), now));
    }

    @Test
    void proTakesPrecedenceOverPremiumAndAdminsAreUnlimited() {
        assertEquals(12, SubscriptionPlans.listingLimit(withPro(withPremium(user()), SubscriptionPlan.PRO), now));
        User admin = user();
        admin.setRole(Role.ADMIN);
        assertNull(SubscriptionPlans.listingLimit(admin, now));
    }

    @Test
    void expiredProFallsBackToFreeAndProPlusIsReported() {
        User expired = withPro(user(), SubscriptionPlan.PRO_PLUS);
        expired.setProUntil(now.minusSeconds(60));
        assertEquals(3, SubscriptionPlans.listingLimit(expired, now));
        assertEquals(SubscriptionPlan.PRO_PLUS, withPro(user(), SubscriptionPlan.PRO_PLUS).activeSubscription(now));
    }

    @Test
    void yearlyPriceGivesTwoMonthsFree() {
        assertEquals(990, SubscriptionPlans.yearlyPrice(SubscriptionPlan.PREMIUM));
        assertEquals(2490, SubscriptionPlans.yearlyPrice(SubscriptionPlan.PRO));
        assertEquals(4990, SubscriptionPlans.yearlyPrice(SubscriptionPlan.PRO_PLUS));
    }

    @Test
    void boostSlotsFollowThePlan() {
        assertEquals(0, SubscriptionPlans.boostSlots(null));
        assertEquals(2, SubscriptionPlans.boostSlots(SubscriptionPlan.PREMIUM));
        assertEquals(4, SubscriptionPlans.boostSlots(SubscriptionPlan.PRO));
        assertNull(SubscriptionPlans.boostSlots(SubscriptionPlan.PRO_PLUS));
    }

    @Test
    void onlyChosenListingsOfActiveSubscribersAreHighlighted() {
        com.speedshift.api.entity.Listing chosen = com.speedshift.api.entity.Listing.builder().id(1L).subscriptionBoost(true).build();
        com.speedshift.api.entity.Listing other = com.speedshift.api.entity.Listing.builder().id(2L).build();
        org.junit.jupiter.api.Assertions.assertTrue(ListingService.highlightedNow(chosen, withPremium(user()), now));
        org.junit.jupiter.api.Assertions.assertFalse(ListingService.highlightedNow(other, withPremium(user()), now));
        // Abonnement expiré : le choix n'a plus d'effet.
        User expired = user();
        expired.setPremiumUntil(now.minus(1, ChronoUnit.DAYS));
        org.junit.jupiter.api.Assertions.assertFalse(ListingService.highlightedNow(chosen, expired, now));
        // Pro+ : toutes les annonces.
        org.junit.jupiter.api.Assertions.assertTrue(ListingService.highlightedNow(other, withPro(user(), SubscriptionPlan.PRO_PLUS), now));
        // Boost payant à l'unité, sans abonnement.
        com.speedshift.api.entity.Listing paid = com.speedshift.api.entity.Listing.builder().id(3L).boostedUntil(later).build();
        org.junit.jupiter.api.Assertions.assertTrue(ListingService.highlightedNow(paid, user(), now));
    }

    private User user() {
        return User.builder().id(1L).email("u@example.test").firstName("T").lastName("U").role(Role.CLIENT).enabled(true).build();
    }

    private User withPremium(User user) {
        user.setPremiumUntil(later);
        return user;
    }

    private User withPro(User user, SubscriptionPlan plan) {
        user.setProUntil(later);
        user.setProPlan(plan);
        return user;
    }
}
