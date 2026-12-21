package com.speedshift.api.service;

import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.SubscriptionPlan;

import java.time.Instant;

/**
 * Grille des offres SpeedShift : prix, quotas d'annonces et libellés.
 * Le paiement se fait hors ligne (WhatsApp) puis un administrateur active l'offre.
 */
public final class SubscriptionPlans {

    public static final int FREE_LISTING_LIMIT = 3;
    public static final int PREMIUM_LISTING_LIMIT = 10;
    public static final int PRO_LISTING_LIMIT = 30;
    public static final int PRO_TRIAL_DAYS = 14;

    private SubscriptionPlans() {}

    public enum Billing { MONTHLY, YEARLY, TRIAL }

    public static int monthlyPrice(SubscriptionPlan plan) {
        return switch (plan) {
            case PREMIUM -> 99;
            case PRO -> 249;
            case PRO_PLUS -> 499;
        };
    }

    /** Paiement annuel : 10 mois payés, 2 mois offerts. */
    public static int yearlyPrice(SubscriptionPlan plan) {
        return monthlyPrice(plan) * 10;
    }

    public static String label(SubscriptionPlan plan) {
        return switch (plan) {
            case PREMIUM -> "Premium";
            case PRO -> "Pro";
            case PRO_PLUS -> "Pro+";
        };
    }

    /** Nombre maximal d'annonces actives, ou {@code null} si illimité. */
    public static Integer listingLimit(SubscriptionPlan plan) {
        if (plan == null) return FREE_LISTING_LIMIT;
        return switch (plan) {
            case PREMIUM -> PREMIUM_LISTING_LIMIT;
            case PRO -> PRO_LISTING_LIMIT;
            case PRO_PLUS -> null;
        };
    }

    public static Integer listingLimit(User user, Instant now) {
        if (user.getRole() == User.Role.ADMIN) return null;
        return listingLimit(user.activeSubscription(now));
    }

    public static String priceText(SubscriptionPlan plan, Billing billing) {
        return switch (billing) {
            case MONTHLY -> monthlyPrice(plan) + " DH/mois";
            case YEARLY -> yearlyPrice(plan) + " DH/an (2 mois offerts)";
            case TRIAL -> "essai gratuit de " + PRO_TRIAL_DAYS + " jours";
        };
    }
}
