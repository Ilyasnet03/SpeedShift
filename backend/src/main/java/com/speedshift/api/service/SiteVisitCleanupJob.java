package com.speedshift.api.service;

import com.speedshift.api.repository.SiteVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
public class SiteVisitCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(SiteVisitCleanupJob.class);

    private final SiteVisitRepository siteVisitRepository;

    public SiteVisitCleanupJob(SiteVisitRepository siteVisitRepository) {
        this.siteVisitRepository = siteVisitRepository;
    }

    public static final int RETENTION_DAYS = 90;

    @Scheduled(cron = DailyJobs.CRON, zone = DailyJobs.ZONE)
    public void purge() {
        int deleted = siteVisitRepository.deleteOlderThan(LocalDate.now().minusDays(RETENTION_DAYS - 1L).atStartOfDay());
        log.info("Purge des visites : {} lignes supprimées", deleted);
    }
}
