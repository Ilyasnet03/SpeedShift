package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Annonces boostées au choix de l'abonné : Premium 2, Pro 4, Pro+ toutes.
 * Le vendeur choisit lui-même ses annonces boostées dans « Mes annonces » ; le boost ne compte que
 * tant que l'abonnement est actif (voir {@link ListingService#highlightedNow}).
 */
@Service
public class SubscriptionBoostService {

    private static final Set<String> BOOSTABLE_STATUSES = Set.of("published", "reserved");

    private final ListingRepository listings;
    private final UserRepository users;

    public SubscriptionBoostService(ListingRepository listings, UserRepository users) {
        this.listings = listings;
        this.users = users;
    }

    /** slots : null = toutes les annonces (Pro+), 0 = aucun abonnement. */
    public record BoostStatus(String plan, Integer slots, long used) {}

    public BoostStatus status(User principal) {
        User user = users.findById(principal.getId()).orElse(principal);
        User.SubscriptionPlan plan = user.activeSubscription(Instant.now());
        return new BoostStatus(plan == null ? "FREE" : plan.name(), SubscriptionPlans.boostSlots(plan),
            listings.countSubscriptionBoosted(user.getId()));
    }

    @Transactional
    public BoostStatus set(Long listingId, User actor, boolean boosted) {
        Listing listing = listings.findById(listingId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (!actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez booster que vos propres annonces.");
        }
        if (!boosted) {
            listing.setSubscriptionBoost(false);
            listing.setSubscriptionBoostedAt(null);
            listings.save(listing);
            return status(actor);
        }
        User user = users.findByIdForUpdate(actor.getId()).orElse(actor);
        User.SubscriptionPlan plan = user.activeSubscription(Instant.now());
        Integer slots = SubscriptionPlans.boostSlots(plan);
        if (plan == null || (slots != null && slots == 0)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Un abonnement Premium ou Pro est nécessaire pour booster une annonce.");
        }
        if (slots == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Avec Pro+, toutes vos annonces sont déjà boostées.");
        }
        if (listing.getStatus() == null || !BOOSTABLE_STATUSES.contains(listing.getStatus().toLowerCase())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seule une annonce en ligne peut être boostée.");
        }
        if (Boolean.TRUE.equals(listing.getSubscriptionBoost())) return status(actor);
        if (listings.countSubscriptionBoosted(user.getId()) >= slots) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vous utilisez déjà vos " + slots
                + " boosts. Retirez le boost d'une autre annonce pour le déplacer.");
        }
        listing.setSubscriptionBoost(true);
        listing.setSubscriptionBoostedAt(Instant.now());
        listings.save(listing);
        return status(actor);
    }

    /**
     * Après un changement d'offre (ex. Pro → Premium), retire le boost des annonces en trop,
     * en gardant les plus récemment choisies. Sans abonnement, les choix sont conservés pour un
     * éventuel renouvellement : ils n'ont aucun effet tant que l'offre est inactive.
     */
    @Transactional
    public int trimToPlan(Long userId) {
        User user = users.findById(userId).orElse(null);
        if (user == null) return 0;
        Integer slots = SubscriptionPlans.boostSlots(user.activeSubscription(Instant.now()));
        if (slots == null || slots == 0) return 0;
        List<Listing> chosen = listings.findSubscriptionBoosted(userId);
        int removed = 0;
        for (int i = slots; i < chosen.size(); i++) {
            Listing listing = chosen.get(i);
            listing.setSubscriptionBoost(false);
            listing.setSubscriptionBoostedAt(null);
            listings.save(listing);
            removed++;
        }
        return removed;
    }
}
