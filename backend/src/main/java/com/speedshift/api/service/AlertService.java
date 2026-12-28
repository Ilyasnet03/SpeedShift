package com.speedshift.api.service;

import com.speedshift.api.dto.AlertDtos.SavedSearchRequest;
import com.speedshift.api.dto.AlertDtos.SavedSearchResponse;
import com.speedshift.api.entity.Favorite;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.SavedSearch;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.FavoriteRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.NotificationRepository;
import com.speedshift.api.repository.SavedSearchRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;

/**
 * Favoris enregistrés sur le serveur, alertes de recherche et baisses de prix.
 * Les notifications partent dans le centre de notifications de l'appli (cloche).
 */
@Service
public class AlertService {

    public static final int MAX_SAVED_SEARCHES = 10;
    public static final int MAX_FAVORITES = 500;
    /** Durée d'affichage de l'ancien prix barré après une baisse. */
    public static final int PRICE_DROP_DISPLAY_DAYS = 14;
    /** Au-delà, une nouvelle baisse repart du prix courant et non du prix d'origine. */
    private static final int PRICE_DROP_MEMORY_DAYS = 30;
    private static final Set<String> PUBLIC_STATUSES = Set.of("published", "reserved");
    /** Une annonce vendue reste dans les favoris (elle ne déclenche simplement plus d'alerte de prix). */
    private static final Set<String> FAVORITABLE_STATUSES = Set.of("published", "reserved", "sold");

    private final FavoriteRepository favorites;
    private final SavedSearchRepository savedSearches;
    private final ListingRepository listings;
    private final NotificationRepository notificationRepository;
    private final NotificationService notifications;

    public AlertService(FavoriteRepository favorites, SavedSearchRepository savedSearches, ListingRepository listings,
                        NotificationRepository notificationRepository, NotificationService notifications) {
        this.favorites = favorites;
        this.savedSearches = savedSearches;
        this.listings = listings;
        this.notificationRepository = notificationRepository;
        this.notifications = notifications;
    }

    // ---------- Favoris ----------

    public List<Long> favoriteIds(User user) {
        return favorites.findListingIdsByUserId(user.getId());
    }

    @Transactional
    public List<Long> addFavorite(User user, Long listingId) {
        Listing listing = listings.findById(listingId).filter(AlertService::isFavoritable)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (!favorites.existsByUserIdAndListingId(user.getId(), listing.getId())) {
            if (favorites.countByUserId(user.getId()) >= MAX_FAVORITES) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Vous avez atteint " + MAX_FAVORITES + " favoris. Retirez-en avant d'en ajouter.");
            }
            favorites.save(Favorite.builder().userId(user.getId()).listingId(listing.getId()).createdAt(LocalDateTime.now()).build());
        }
        return favoriteIds(user);
    }

    @Transactional
    public List<Long> removeFavorite(User user, Long listingId) {
        favorites.deleteByUserIdAndListingId(user.getId(), listingId);
        return favoriteIds(user);
    }

    /** Fusionne les favoris gardés sur l'appareil avec ceux du compte (rien n'est retiré). */
    @Transactional
    public List<Long> syncFavorites(User user, List<Long> ids) {
        Set<Long> known = new HashSet<>(favoriteIds(user));
        long count = known.size();
        Set<Long> wanted = new LinkedHashSet<>(ids);
        wanted.removeAll(known);
        wanted.remove(null);
        if (!wanted.isEmpty()) {
            LocalDateTime now = LocalDateTime.now();
            for (Listing listing : listings.findAllById(wanted)) {
                if (count >= MAX_FAVORITES) break;
                if (!isFavoritable(listing)) continue;
                favorites.save(Favorite.builder().userId(user.getId()).listingId(listing.getId()).createdAt(now).build());
                count++;
            }
        }
        return favoriteIds(user);
    }

    // ---------- Alertes de recherche ----------

    public List<SavedSearchResponse> savedSearches(User user) {
        return savedSearches.findByUserIdOrderByCreatedAtDesc(user.getId()).stream().map(AlertService::toResponse).toList();
    }

    @Transactional
    public SavedSearchResponse createSavedSearch(User user, SavedSearchRequest request) {
        String category = blankToNull(request.category());
        String city = blankToNull(request.city());
        String query = blankToNull(request.query());
        BigDecimal priceMin = positiveOrNull(request.priceMin());
        BigDecimal priceMax = positiveOrNull(request.priceMax());
        if (category == null && city == null && query == null && priceMin == null && priceMax == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisissez au moins un critère (catégorie, ville, mots-clés ou prix) pour créer une alerte.");
        }
        if (priceMin != null && priceMax != null && priceMin.compareTo(priceMax) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le prix minimum doit être inférieur au prix maximum.");
        }
        List<SavedSearch> existing = savedSearches.findByUserIdOrderByCreatedAtDesc(user.getId());
        for (SavedSearch search : existing) {
            if (Objects.equals(lower(search.getCategory()), lower(category)) && Objects.equals(normalize(search.getCity()), normalize(city))
                && Objects.equals(normalize(search.getQuery()), normalize(query))
                && sameAmount(search.getPriceMin(), priceMin) && sameAmount(search.getPriceMax(), priceMax)) {
                return toResponse(search);
            }
        }
        if (existing.size() >= MAX_SAVED_SEARCHES) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vous avez déjà " + MAX_SAVED_SEARCHES + " alertes. Supprimez-en une pour en créer une nouvelle.");
        }
        SavedSearch saved = savedSearches.save(SavedSearch.builder()
            .userId(user.getId()).category(category).city(city).query(query)
            .priceMin(priceMin).priceMax(priceMax).createdAt(LocalDateTime.now())
            .build());
        return toResponse(saved);
    }

    @Transactional
    public void deleteSavedSearch(User user, Long id) {
        SavedSearch search = savedSearches.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Alerte introuvable."));
        savedSearches.delete(search);
    }

    /** Nouvelle annonce en ligne : prévient chaque utilisateur dont une alerte correspond (une seule fois par annonce). */
    @Transactional
    public int listingPublished(Listing listing) {
        if (listing == null || listing.getId() == null || !"published".equalsIgnoreCase(listing.getStatus())) return 0;
        Long sellerId = listing.getSellerId() == null ? -1L : listing.getSellerId();
        Set<Long> notified = new HashSet<>();
        LocalDateTime now = LocalDateTime.now();
        for (SavedSearch search : savedSearches.findCandidates(listing.getCategory(), sellerId)) {
            if (!matches(search, listing) || notified.contains(search.getUserId())) continue;
            notified.add(search.getUserId());
            search.setLastNotifiedAt(now);
            if (notificationRepository.existsByUserIdAndRelatedListingIdAndType(search.getUserId(), listing.getId(), NotificationType.SAVED_SEARCH_MATCH)) continue;
            notifications.createNotification(search.getUserId(), NotificationType.SAVED_SEARCH_MATCH,
                "Nouvelle annonce pour votre alerte",
                listing.getTitle() + (listing.getPrice() != null ? " – " + formatPrice(listing.getPrice()) : "") + (listing.getCity() != null ? " à " + listing.getCity() : "")
                    + " (alerte « " + label(search) + " »)",
                listing.getId(), null, "/listing/" + listing.getId());
        }
        return notified.size();
    }

    static boolean matches(SavedSearch search, Listing listing) {
        if (search.getCategory() != null && !search.getCategory().equalsIgnoreCase(listing.getCategory())) return false;
        if (search.getCity() != null && !Objects.equals(normalize(search.getCity()), normalize(listing.getCity()))) return false;
        BigDecimal price = listing.getPrice();
        if (search.getPriceMin() != null && (price == null || price.compareTo(search.getPriceMin()) < 0)) return false;
        if (search.getPriceMax() != null && (price == null || price.compareTo(search.getPriceMax()) > 0)) return false;
        if (search.getQuery() != null) {
            String haystack = normalize(String.join(" ", Arrays.asList(
                Objects.toString(listing.getTitle(), ""), Objects.toString(listing.getBrand(), ""),
                Objects.toString(listing.getModel(), ""), Objects.toString(listing.getSubcategory(), ""))));
            Set<String> words = new HashSet<>(Arrays.asList(haystack.split(" ")));
            for (String token : normalize(search.getQuery()).split(" ")) {
                if (token.isEmpty()) continue;
                // Mot court (« G », « R1 », « 63 ») : mot entier, sinon il se retrouverait dans presque tout.
                boolean found = token.length() < 3 ? words.contains(token) : haystack.contains(token);
                if (!found) return false;
            }
        }
        return true;
    }

    // ---------- Baisses de prix ----------

    /**
     * À appeler après la modification d'une annonce. Une baisse garde l'ancien prix (barré quelques jours)
     * et prévient ceux qui suivent l'annonce ; une hausse au-delà de l'ancien prix efface la baisse.
     */
    @Transactional
    public void priceChanged(Listing listing, BigDecimal oldPrice) {
        BigDecimal price = listing.getPrice();
        if (price == null) {
            // Prix retiré (« Prix sur demande ») : plus d'ancien prix à barrer.
            listing.setPreviousPrice(null);
            listing.setPriceDroppedAt(null);
            return;
        }
        if (oldPrice == null || oldPrice.signum() <= 0) return;
        LocalDateTime now = LocalDateTime.now();
        if (price.compareTo(oldPrice) < 0) {
            boolean recentDrop = listing.getPreviousPrice() != null && listing.getPriceDroppedAt() != null
                && listing.getPriceDroppedAt().isAfter(now.minusDays(PRICE_DROP_MEMORY_DAYS))
                && listing.getPreviousPrice().compareTo(oldPrice) > 0;
            BigDecimal reference = recentDrop ? listing.getPreviousPrice() : oldPrice;
            listing.setPreviousPrice(reference);
            listing.setPriceDroppedAt(now);
            if (!isPublic(listing)) return;
            for (Long userId : favorites.findUserIdsByListingId(listing.getId())) {
                if (userId.equals(listing.getSellerId())) continue;
                notifications.createNotification(userId, NotificationType.PRICE_DROP,
                    "Baisse de prix sur un favori",
                    listing.getTitle() + " : " + formatPrice(oldPrice) + " → " + formatPrice(price),
                    listing.getId(), null, "/listing/" + listing.getId());
            }
        } else if (listing.getPreviousPrice() != null && price.compareTo(listing.getPreviousPrice()) >= 0) {
            listing.setPreviousPrice(null);
            listing.setPriceDroppedAt(null);
        }
    }

    /** Ancien prix à afficher barré, ou null (pas de baisse récente). */
    public static BigDecimal visiblePreviousPrice(Listing listing) {
        BigDecimal previous = listing.getPreviousPrice();
        if (previous == null || listing.getPriceDroppedAt() == null || listing.getPrice() == null) return null;
        if (previous.compareTo(listing.getPrice()) <= 0) return null;
        return listing.getPriceDroppedAt().isAfter(LocalDateTime.now().minusDays(PRICE_DROP_DISPLAY_DAYS)) ? previous : null;
    }

    // ---------- Suppression de compte ----------

    @Transactional
    public void forgetUser(Long userId, List<Long> ownListingIds) {
        favorites.deleteByUserId(userId);
        savedSearches.deleteByUserId(userId);
        if (!ownListingIds.isEmpty()) favorites.deleteByListingIdIn(ownListingIds);
    }

    // ---------- Utilitaires ----------

    private static boolean isFavoritable(Listing listing) {
        return listing.getStatus() != null && FAVORITABLE_STATUSES.contains(listing.getStatus().toLowerCase(Locale.ROOT));
    }

    private static boolean isPublic(Listing listing) {
        return listing.getStatus() != null && PUBLIC_STATUSES.contains(listing.getStatus().toLowerCase(Locale.ROOT));
    }

    static String label(SavedSearch search) {
        List<String> parts = new ArrayList<>();
        if (search.getQuery() != null) parts.add(search.getQuery());
        if (search.getCategory() != null) parts.add(search.getCategory());
        if (search.getCity() != null) parts.add(search.getCity());
        if (search.getPriceMin() != null && search.getPriceMax() != null) parts.add(formatPrice(search.getPriceMin()) + " à " + formatPrice(search.getPriceMax()));
        else if (search.getPriceMax() != null) parts.add("jusqu'à " + formatPrice(search.getPriceMax()));
        else if (search.getPriceMin() != null) parts.add("dès " + formatPrice(search.getPriceMin()));
        return String.join(", ", parts);
    }

    private static SavedSearchResponse toResponse(SavedSearch search) {
        return new SavedSearchResponse(search.getId(), search.getCategory(), search.getCity(), search.getQuery(),
            search.getPriceMin(), search.getPriceMax(), label(search), search.getCreatedAt());
    }

    static String formatPrice(BigDecimal amount) {
        if (amount == null) return "";
        return String.format(Locale.FRANCE, "%,.0f", amount).replace('\u202f', ' ').replace('\u00a0', ' ') + " DH";
    }

    static String normalize(String value) {
        if (value == null) return null;
        String stripped = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return stripped.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static String lower(String value) {
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim().replaceAll("\\s+", " ");
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static BigDecimal positiveOrNull(BigDecimal value) {
        return value == null || value.signum() <= 0 ? null : value;
    }

    private static boolean sameAmount(BigDecimal a, BigDecimal b) {
        return a == null ? b == null : b != null && a.compareTo(b) == 0;
    }
}
