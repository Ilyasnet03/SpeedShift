package com.speedshift.api.service;

import com.speedshift.api.repository.ListingViewScheduleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class ListingViewScheduleJob {
    private static final Logger log = LoggerFactory.getLogger(ListingViewScheduleJob.class);
    private final ListingViewScheduleRepository schedules;
    private final ListingViewScheduleService service;

    public ListingViewScheduleJob(ListingViewScheduleRepository schedules, ListingViewScheduleService service) {
        this.schedules = schedules;
        this.service = service;
    }

    @Scheduled(fixedDelay = 60000, initialDelay = 60000)
    public void advanceSchedules() {
        Instant now = Instant.now();
        for (Long listingId : schedules.findActiveListingIds()) {
            try {
                service.advance(listingId, now);
            } catch (RuntimeException exception) {
                log.error("Impossible de faire progresser les vues de l'annonce {}", listingId, exception);
            }
        }
    }
}
