package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * Options payantes à l'unité sur une annonce : « Remonter en tête », badge « Urgent », « Vitrine accueil ».
 * Le vendeur fait sa demande (WhatsApp + notification admin), l'administrateur l'active après paiement.
 * Les comptes Pro et Pro+ ont en plus une remontée automatique par jour.
 */
@Service
public class ListingOptionService {

    public enum ListingOption {
        BUMP("Remonter en tête", 10, 0),
        URGENT("Badge Urgent", 15, 7),
        SHOWCASE("Vitrine accueil", 49, 7);

        public final String label;
        public final int price;
        /** Durée par défaut en jours (0 = effet immédiat, sans durée). */
        public final int days;

        ListingOption(String label, int price, int days) {
            this.label = label;
            this.price = price;
            this.days = days;
        }
    }

    private final ListingRepository listings;
    private final UserRepository users;
    private final NotificationService notifications;

    public ListingOptionService(ListingRepository listings, UserRepository users, NotificationService notifications) {
        this.listings = listings;
        this.users = users;
        this.notifications = notifications;
    }

    public void request(Long listingId, User actor, ListingOption option) {
        if (option == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Option invalide.");
        Listing listing = find(listingId);
        if (!actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cette option ne concerne que vos propres annonces.");
        }
        ListingService.rejectIfBoostedBySubscription(listing, actor);
        String duration = option.days > 0 ? " (" + option.days + " jours)" : "";
        String message = actor.getFirstName() + " " + actor.getLastName() + " (" + actor.getPhone() + ") demande l'option « "
            + option.label + " »" + duration + " à " + option.price + " DH pour l'annonce #" + listingId + " « " + listing.getTitle() + " ».";
        users.findByRoleOrderByCreatedAtDesc(User.Role.ADMIN).forEach(admin ->
            notifications.createNotification(admin.getId(), NotificationType.SYSTEM_ANNOUNCEMENT,
                "Demande d'option : " + option.label, message, listingId, actor.getId(), "/listing/" + listingId));
    }

    /** Active (days > 0, ou BUMP) ou retire (days <= 0) une option. */
    @Transactional
    public void apply(Long listingId, ListingOption option, Integer days) {
        if (option == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Option invalide.");
        Listing listing = find(listingId);
        Instant now = Instant.now();
        int duration = days == null ? option.days : days;
        boolean activated;
        switch (option) {
            case BUMP -> {
                listing.setBumpedAt(LocalDateTime.now());
                activated = true;
            }
            case URGENT -> {
                listing.setUrgentUntil(duration <= 0 ? null : extend(listing.getUrgentUntil(), now, duration));
                activated = duration > 0;
            }
            case SHOWCASE -> {
                listing.setShowcaseUntil(duration <= 0 ? null : extend(listing.getShowcaseUntil(), now, duration));
                activated = duration > 0;
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Option invalide.");
        }
        listings.save(listing);
        if (activated && listing.getSellerId() != null) {
            String text = switch (option) {
                case BUMP -> "Votre annonce « " + listing.getTitle() + " » est remontée en tête des résultats.";
                case URGENT -> "Votre annonce « " + listing.getTitle() + " » affiche le badge Urgent pendant " + duration + " jours.";
                case SHOWCASE -> "Votre annonce « " + listing.getTitle() + " » est dans la vitrine de l'accueil pendant " + duration + " jours.";
            };
            notifications.createNotification(listing.getSellerId(), NotificationType.SUBSCRIPTION_PROMOTION,
                option.label + " activé", text, listingId, null, "/listing/" + listingId);
        }
    }

    /** Remontée automatique quotidienne : l'annonce la moins récemment remontée de chaque compte Pro / Pro+. */
    @Transactional
    public int autoBumpProListings() {
        Instant now = Instant.now();
        LocalDateTime dayAgo = LocalDateTime.now().minusHours(23);
        int bumped = 0;
        for (User user : users.findAll()) {
            if (user.getProUntil() == null || !user.getProUntil().isAfter(now)) continue;
            for (Listing listing : listings.findOldestPublishedBySeller(user.getId(), PageRequest.of(0, 1))) {
                LocalDateTime last = listing.getBumpedAt() != null ? listing.getBumpedAt() : listing.getCreatedAt();
                if (last != null && last.isAfter(dayAgo)) continue;
                listing.setBumpedAt(LocalDateTime.now());
                listings.save(listing);
                bumped++;
            }
        }
        return bumped;
    }

    private Instant extend(Instant current, Instant now, int days) {
        Instant base = current != null && current.isAfter(now) ? current : now;
        return base.plus(days, ChronoUnit.DAYS);
    }

    private Listing find(Long id) {
        return listings.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
    }
}
