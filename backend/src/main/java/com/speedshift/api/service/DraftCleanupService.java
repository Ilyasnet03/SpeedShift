package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.repository.ListingRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Cycle de vie des brouillons d'annonces :
 * rappel « à terminer » après 24 h sans modification, puis suppression après
 * {@link ListingService#DRAFT_LIFETIME_DAYS} jours sans modification.
 */
@Service
public class DraftCleanupService {
    public static final int REMIND_AFTER_HOURS = 24;

    private final ListingRepository listings;
    private final NotificationService notifications;

    public DraftCleanupService(ListingRepository listings, NotificationService notifications) {
        this.listings = listings;
        this.notifications = notifications;
    }

    /** Envoie le rappel aux brouillons inactifs depuis 24 h. Un brouillon vide (ni titre ni photo) est laissé de côté. */
    @Transactional
    public int remindIdleDrafts(LocalDateTime now) {
        LocalDateTime staleBefore = now.minusDays(ListingService.DRAFT_LIFETIME_DAYS);
        int sent = 0;
        for (Listing draft : listings.findDraftsToRemind(now.minusHours(REMIND_AFTER_HOURS))) {
            draft.setDraftRemindedAt(now);
            if (draft.getSellerId() == null || draft.getUpdatedAt().isBefore(staleBefore) || isEmpty(draft)) continue;
            notifications.notifyDraftReminder(draft, draft.getUpdatedAt().plusDays(ListingService.DRAFT_LIFETIME_DAYS));
            sent++;
        }
        return sent;
    }

    /** Supprime les brouillons non modifiés depuis 5 jours, avec leurs rappels. */
    @Transactional
    public int deleteStaleDrafts(LocalDateTime now) {
        List<Listing> stale = listings.findStaleDrafts(now.minusDays(ListingService.DRAFT_LIFETIME_DAYS));
        if (stale.isEmpty()) return 0;
        notifications.clearDraftReminders(stale.stream().map(Listing::getId).toList());
        listings.deleteAll(stale);
        return stale.size();
    }

    private static boolean isEmpty(Listing draft) {
        boolean noTitle = draft.getTitle() == null || draft.getTitle().isBlank();
        boolean noPhoto = draft.getImageUrl() == null || draft.getImageUrl().isBlank();
        return noTitle && noPhoto;
    }
}
