package com.speedshift.api.service;

import com.speedshift.api.repository.ListingViewScheduleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Component
public class ListingViewScheduleJob {
    static final String DAY = "0 0,30 7-23 * * *";
    static final String NIGHT = "0 0 1,3,5 * * *";
    private static final Logger log = LoggerFactory.getLogger(ListingViewScheduleJob.class);
    private final ListingViewScheduleRepository schedules;
    private final ListingViewScheduleService service;

    public ListingViewScheduleJob(ListingViewScheduleRepository schedules, ListingViewScheduleService service) {
        this.schedules = schedules;
        this.service = service;
    }

    // La journée (7 h – 23 h 30, heure du Maroc) : toutes les 30 min. La nuit : à 1 h, 3 h et 5 h seulement.
    // Jamais chaque minute : la base Neon doit pouvoir se mettre en veille entre deux passages.
    // Le calcul suit le temps écoulé, et les stats vendeur/admin le refont à la lecture : rien n'est perdu.
    // Les passages tombent à l'heure pile ou à la demie, comme les tâches de DailyJobs (8 h), pour partager un même réveil.
    @Scheduled(cron = DAY, zone = DailyJobs.ZONE)
    @Scheduled(cron = NIGHT, zone = DailyJobs.ZONE)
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
