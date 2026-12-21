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
        assertEquals(10, SubscriptionPlans.listingLimit(withPremium(user()), now));
        assertEquals(30, SubscriptionPlans.listingLimit(withPro(user(), SubscriptionPlan.PRO), now));
        assertNull(SubscriptionPlans.listingLimit(withPro(user(), SubscriptionPlan.PRO_PLUS), now));
    }

    @Test
    void proTakesPrecedenceOverPremiumAndAdminsAreUnlimited() {
        assertEquals(30, SubscriptionPlans.listingLimit(withPro(withPremium(user()), SubscriptionPlan.PRO), now));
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
