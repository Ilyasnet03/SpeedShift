package com.speedshift.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tâches des comptes Pro, rejouables sans effet de bord : remontée automatique quotidienne
 * et rapport du mois écoulé (envoyé une seule fois par mois et par compte).
 */
@Component
public class ProAccountJob {
    private static final Logger log = LoggerFactory.getLogger(ProAccountJob.class);

    private final ListingOptionService options;
    private final ProReportService reports;

    public ProAccountJob(ListingOptionService options, ProReportService reports) {
        this.options = options;
        this.reports = reports;
    }

    @Scheduled(cron = DailyJobs.CRON, zone = DailyJobs.ZONE)
    public void run() {
        try {
            int bumped = options.autoBumpProListings();
            int sent = reports.sendMonthlyReports();
            if (bumped > 0 || sent > 0) log.info("Comptes Pro : {} annonce(s) remontée(s), {} rapport(s) envoyé(s)", bumped, sent);
        } catch (RuntimeException error) {
            log.warn("Tâche des comptes Pro en échec", error);
        }
    }
}
