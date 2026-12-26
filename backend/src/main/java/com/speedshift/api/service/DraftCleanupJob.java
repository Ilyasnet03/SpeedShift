package com.speedshift.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Une fois par jour (voir DailyJobs) : rappels des brouillons inactifs (24 h) et suppression des brouillons abandonnés (5 jours). */
@Component
public class DraftCleanupJob {
    private static final Logger log = LoggerFactory.getLogger(DraftCleanupJob.class);
    private final DraftCleanupService drafts;

    public DraftCleanupJob(DraftCleanupService drafts) {
        this.drafts = drafts;
    }

    @Scheduled(cron = DailyJobs.CRON, zone = DailyJobs.ZONE)
    public void run() {
        LocalDateTime now = LocalDateTime.now();
        int deleted = drafts.deleteStaleDrafts(now);
        int reminded = drafts.remindIdleDrafts(now);
        if (deleted > 0 || reminded > 0) {
            log.info("Brouillons : {} supprimé(s), {} rappel(s) envoyé(s)", deleted, reminded);
        }
    }
}
