package com.speedshift.api.service;

/**
 * Heure commune des tâches quotidiennes (brouillons, comptes Pro, rappels d'abonnement, purge des visites).
 * Elles tournent ensemble pour ne réveiller la base Neon qu'une fois par jour : chaque réveil coûte
 * au moins 5 minutes de calcul. 8 h, heure du Maroc, pour que la remontée quotidienne des annonces Pro
 * tombe au début de la journée.
 */
public final class DailyJobs {
    public static final String CRON = "0 0 8 * * *";
    public static final String ZONE = "Africa/Casablanca";

    private DailyJobs() {
    }
}
