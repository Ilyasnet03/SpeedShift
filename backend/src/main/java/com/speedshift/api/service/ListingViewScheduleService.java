package com.speedshift.api.service;

import com.speedshift.api.dto.AdminDtos.ViewSchedule;
import com.speedshift.api.dto.AdminDtos.ViewScheduleState;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.ListingViewSchedule;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingEventRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingViewScheduleRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigInteger;
import java.time.Duration;
import java.time.Instant;

@Service
public class ListingViewScheduleService {
    private final ListingRepository listings;
    private final ListingEventRepository events;
    private final ListingViewScheduleRepository schedules;
    private final UserRepository users;
    private final AuditService audit;

    public ListingViewScheduleService(ListingRepository listings, ListingEventRepository events,
                                      ListingViewScheduleRepository schedules, UserRepository users, AuditService audit) {
        this.listings = listings;
        this.events = events;
        this.schedules = schedules;
        this.users = users;
        this.audit = audit;
    }

    public ViewScheduleState get(Long listingId) {
        return new ViewScheduleState(schedules.findById(listingId).map(schedule ->
            new ViewSchedule(schedule.getTarget(), schedule.getAmount(), schedule.getAdded(),
                schedule.getStartedAt(), schedule.getEndsAt())).orElse(null));
    }

    @Transactional
    public void start(Long listingId, long target, int durationHours, User actor) {
        if (target < 1 || target > Integer.MAX_VALUE || durationHours < 1 || durationHours > 8760) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Objectif ou durée invalide.");
        }
        Listing listing = lockListing(listingId);
        User seller = listing.getSellerId() == null ? null : users.findById(listing.getSellerId()).orElse(null);
        Instant now = Instant.now();
        if (seller == null || seller.getPremiumUntil() == null || !seller.getPremiumUntil().isAfter(now)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le vendeur doit disposer d'un abonnement Premium actif.");
        }
        ListingViewSchedule existing = schedules.findById(listingId).orElse(null);
        long justAdded = existing == null ? 0 : applyProgress(listingId, existing, now);
        long current = events.countByListingIdAndEventType(listingId, "VIEW") + listing.getViewAdjustment() + justAdded;
        if (target <= current) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'objectif doit dépasser le total actuel.");
        }
        long amount = target - current;
        ListingViewSchedule schedule = existing == null ? new ListingViewSchedule() : existing;
        schedule.setListingId(listingId);
        schedule.setTarget(target);
        schedule.setAmount(amount);
        schedule.setAdded(0);
        schedule.setStartedAt(now);
        schedule.setEndsAt(now.plus(Duration.ofHours(durationHours)));
        schedules.save(schedule);
        audit.log(actor, "LISTING_VIEWS_SCHEDULED", "LISTING", listingId,
            "Objectif : " + target + ", ajout prévu : " + amount + ", durée : " + durationHours + " h");
    }

    @Transactional
    public void cancel(Long listingId, User actor) {
        lockListing(listingId);
        ListingViewSchedule schedule = schedules.findById(listingId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aucune progression programmée."));
        applyProgress(listingId, schedule, Instant.now());
        schedules.delete(schedule);
        audit.log(actor, "LISTING_VIEWS_SCHEDULE_CANCELLED", "LISTING", listingId, "Progression arrêtée");
    }

    @Transactional
    public void advance(Long listingId, Instant now) {
        if (listings.findLockedById(listingId).isEmpty()) return;
        schedules.findById(listingId).ifPresent(schedule -> applyProgress(listingId, schedule, now));
    }

    private Listing lockListing(Long listingId) {
        return listings.findLockedById(listingId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
    }

    private long applyProgress(Long listingId, ListingViewSchedule schedule, Instant now) {
        long duration = Duration.between(schedule.getStartedAt(), schedule.getEndsAt()).toMillis();
        long elapsed = Math.max(0, Math.min(duration, Duration.between(schedule.getStartedAt(), now).toMillis()));
        long due = BigInteger.valueOf(schedule.getAmount()).multiply(BigInteger.valueOf(elapsed))
            .divide(BigInteger.valueOf(duration)).longValueExact();
        long increment = due - schedule.getAdded();
        if (increment <= 0) return 0;
        if (listings.addViewAdjustment(listingId, increment, Integer.MAX_VALUE - increment) != 1) {
            throw new IllegalStateException("Impossible d'appliquer la progression des vues pour l'annonce " + listingId);
        }
        schedule.setAdded(due);
        return increment;
    }
}
