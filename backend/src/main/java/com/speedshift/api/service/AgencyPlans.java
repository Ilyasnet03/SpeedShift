package com.speedshift.api.service;

import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.AgencyPlan;

import java.time.Instant;

/**
 * Catalogue des offres agences de location. À garder aligné avec frontend/src/lib/agencyPlans.tsx.
 * Essentiel (gratuit) : plafond du compte (5 par défaut, modifiable par l'administrateur).
 */
public final class AgencyPlans {

    public static final int PRO_VEHICLE_LIMIT = 25;
    public static final int TRIAL_DAYS = 7;

    private AgencyPlans() {}

    public static int monthlyPrice(AgencyPlan plan) {
        return plan == AgencyPlan.PREMIUM ? 599 : 299;
    }

    public static int yearlyPrice(AgencyPlan plan) {
        return monthlyPrice(plan) * 10; // 2 mois offerts, comme les offres vendeurs
    }

    public static String label(AgencyPlan plan) {
        return plan == AgencyPlan.PREMIUM ? "Agence Premium" : "Agence Pro";
    }

    /** Plafond de véhicules effectif ; {@code null} = illimité. */
    public static Integer vehicleLimit(User user, Instant now) {
        AgencyPlan plan = user.activeAgencyPlan(now);
        if (plan == AgencyPlan.PREMIUM) return null;
        if (plan == AgencyPlan.PRO) return Math.max(PRO_VEHICLE_LIMIT, user.getRentalVehicleLimit());
        return user.getRentalVehicleLimit();
    }

    /** Ordre d'affichage public : Premium, puis Pro, puis les autres. */
    public static int rank(User owner, Instant now) {
        AgencyPlan plan = owner.activeAgencyPlan(now);
        return plan == AgencyPlan.PREMIUM ? 0 : plan == AgencyPlan.PRO ? 1 : 2;
    }

    public static String priceText(AgencyPlan plan, SubscriptionPlans.Billing billing) {
        return switch (billing) {
            case YEARLY -> yearlyPrice(plan) + " DH/an";
            case TRIAL -> "essai gratuit de " + TRIAL_DAYS + " jours";
            default -> monthlyPrice(plan) + " DH/mois";
        };
    }
}
