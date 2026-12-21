package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.CategorySummary;
import com.speedshift.api.dto.ListingDtos.CreateListingRequest;
import com.speedshift.api.dto.ListingDtos.HomeResponse;
import com.speedshift.api.dto.ListingDtos.ListingDetailResponse;
import com.speedshift.api.dto.ListingDtos.ListingPage;
import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.dto.ListingDtos.MarketSummary;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingSearchRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ListingService {

    private final ListingRepository listingRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final ListingSearchRepository listingSearch;

    @org.springframework.beans.factory.annotation.Autowired
    private com.speedshift.api.repository.DealerStoreRepository dealerStores;

    private Long storeIdFor(User seller) {
        if (seller == null || dealerStores == null || seller.getProUntil() == null || !seller.getProUntil().isAfter(Instant.now())) return null;
        return dealerStores.findByOwnerId(seller.getId()).map(com.speedshift.api.entity.DealerStore::getId).orElse(null);
    }

    public ListingService(
        ListingRepository listingRepository,
        UserRepository userRepository,
        NotificationService notificationService,
        ListingSearchRepository listingSearch
    ) {
        this.listingSearch = listingSearch;
        this.listingRepository = listingRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public static final int DEFAULT_PAGE_SIZE = 24;
    public static final int MAX_PAGE_SIZE = 60;
    private static final int MAX_PAGE = 10_000;

    /** Annonces publiques filtrées, triées et paginées par la base. */
    public ListingPage searchListings(ListingSearchRepository.Criteria criteria, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int safePage = Math.min(Math.max(page, 0), MAX_PAGE);
        Instant now = Instant.now();
        long total = listingSearch.count(criteria, now);
        List<Listing> items = total == 0 ? List.of() : listingSearch.search(criteria, now, safePage * safeSize, safeSize);
        long recent = "featured".equals(criteria.sort()) && total > 0
            ? listingSearch.count(criteria, now, LocalDateTime.now().minusHours(24))
            : 0;
        Map<Long, User> sellers = sellersFor(items);
        List<ListingResponse> content = items.stream()
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();
        int totalPages = (int) ((total + safeSize - 1) / safeSize);
        return new ListingPage(content, safePage, safeSize, total, totalPages, recent);
    }

    public List<ListingResponse> getMyListings(User seller) {
        Instant now = Instant.now();
        return listingRepository.findBySellerIdOrderByCreatedAtDesc(seller.getId()).stream()
            .map(listing -> toResponse(listing, seller, now))
            .toList();
    }

    @Transactional
    public void deleteListing(Long id, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez supprimer que vos propres annonces.");
        }
        listingRepository.delete(listing);
    }

    public ListingResponse createListing(CreateListingRequest request, User seller) {
        if (request.imageUrl() == null || request.imageUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Au moins une photo est obligatoire.");
        }
        LocalDateTime now = LocalDateTime.now();
        enforceListingLimit(seller);
        Listing listing = Listing.builder()
            .title(request.title().trim())
            .category(request.category().trim())
            .subcategory(request.subcategory())
            .brand(clean(request.brand()))
            .model(request.model())
            .year(request.year())
            .mileage(request.mileage())
            .fuel(request.fuel())
            .transmission(request.transmission())
            .city(clean(request.city()))
            .countryCode("MA")
            .imageUrl(request.imageUrl())
            .thumbnailUrl(null)
            .price(request.price())
            .status("published")
            .availability(resolveAvailability(request))
            .sellerName((seller.getFirstName() + " " + seller.getLastName()).trim())
            .sellerPhone(seller.getPhone())
            .sellerId(seller.getId())
            .verified(false)
            .sellerRating(BigDecimal.ZERO)
            .views(0)
            .featured(false)
            .expiryReminderSent(false)
            .showPhone(request.showPhone() == null || request.showPhone())
            .description(request.description())
            .createdAt(now)
            .updatedAt(now)
            .build();

        return toResponse(listingRepository.save(listing));
    }

    @Transactional
    public ListingResponse updateListing(Long id, CreateListingRequest request, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres annonces.");
        }
        listing.setTitle(request.title().trim());
        listing.setCategory(request.category().trim());
        listing.setSubcategory(request.subcategory());
        listing.setBrand(clean(request.brand()));
        listing.setModel(request.model());
        listing.setYear(request.year());
        listing.setMileage(request.mileage());
        listing.setFuel(request.fuel());
        listing.setTransmission(request.transmission());
        listing.setCity(clean(request.city()));
        listing.setPrice(request.price());
        listing.setDescription(request.description());
        listing.setAvailability(resolveAvailability(request));
        if (request.showPhone() != null) {
            listing.setShowPhone(request.showPhone());
        }
        if (request.imageUrl() != null && !request.imageUrl().isBlank()) {
            listing.setImageUrl(request.imageUrl());
        }
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    private String resolveAvailability(CreateListingRequest request) {
        if (!"Pièces & Accessoires".equals(request.category().trim())) return null;
        return request.availability() == null ? "DISPONIBLE" : request.availability();
    }

    @Transactional
    public ListingResponse updateListingStatus(Long id, String status, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres annonces.");
        }
        if (!isPublic(listing.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le statut de cette annonce ne peut pas être modifié.");
        }
        listing.setStatus(status.toLowerCase(java.util.Locale.ROOT));
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    private boolean isPublic(String status) {
        return "published".equalsIgnoreCase(status) || "reserved".equalsIgnoreCase(status) || "sold".equalsIgnoreCase(status);
    }

    private boolean isVisible(Listing listing) {
        return isPublic(listing.getStatus());
    }

    public List<ListingResponse> getPendingListings() {
        List<Listing> pending = listingRepository.findByStatusIgnoreCaseOrderByCreatedAtDesc("pending");
        Map<Long, User> sellers = sellersFor(pending);
        Instant now = Instant.now();
        return pending.stream().map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now)).toList();
    }

    public ListingResponse publishListing(Long id) {
        Listing listing = listingRepository.findById(id)
            .filter(item -> "pending".equalsIgnoreCase(item.getStatus()))
            .orElseThrow(() -> new IllegalArgumentException("Pending listing not found: " + id));
        listing.setStatus("published");
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    public ListingDetailResponse getListingById(Long id) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Listing not found: " + id));
        if (!isVisible(listing)) {
            throw new IllegalArgumentException("Listing not found: " + id);
        }

        User seller = sellerFor(listing);
        return new ListingDetailResponse(
            listing.getId(),
            listing.getTitle(),
            listing.getCategory(),
            listing.getSubcategory(),
            listing.getBrand(),
            listing.getModel(),
            listing.getYear(),
            listing.getMileage(),
            listing.getFuel(),
            listing.getTransmission(),
            listing.getCity(),
            listing.getCountryCode(),
            listing.getImageUrl(),
            listing.getStatus(),
            listing.getPrice(),
            listing.getSellerName(),
            phoneFor(listing),
            listing.getVerified(),
            listing.getSellerRating(),
            listing.getFeatured(),
            null,
            listing.getDescription(),
            buildFeatures(listing),
            buildSpecs(listing),
            listing.getAvailability(),
            listing.getSellerId(),
            listing.getShowPhone(),
            listing.getCreatedAt(),
            isPremium(seller, Instant.now()) || boostedNow(listing),
            seller != null && seller.isSpeedshiftCertified(),
            storeIdFor(seller),
            seller != null ? seller.activeSubscription(Instant.now()) : null,
            urgentNow(listing, Instant.now())
        );
    }

    public HomeResponse getHomePage() {
        Instant now = Instant.now();
        var highlighted = new ListingSearchRepository.Criteria(null, null, null, "newest",
            null, null, null, null, null, null, null, null, null, true);
        // La « Vitrine accueil » (option payante) passe avant les autres annonces mises en avant.
        List<Listing> featuredItems = new ArrayList<>(listingRepository.findShowcase(now, org.springframework.data.domain.PageRequest.of(0, 8)));
        if (featuredItems.size() < 4) {
            java.util.Set<Long> taken = featuredItems.stream().map(Listing::getId).collect(Collectors.toSet());
            listingSearch.search(highlighted, now, 0, 8).stream()
                .filter(item -> !taken.contains(item.getId()))
                .limit(4 - featuredItems.size())
                .forEach(featuredItems::add);
        }
        List<Listing> latestItems = listingSearch.search(ListingSearchRepository.Criteria.of(null, null, null, "newest"), now, 0, 6);
        List<Listing> shown = new ArrayList<>(featuredItems);
        shown.addAll(latestItems);
        Map<Long, User> sellers = sellersFor(shown);
        List<ListingResponse> featured = featuredItems.stream()
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();
        List<ListingResponse> latest = latestItems.stream()
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();

        List<CategorySummary> categories = List.of(
            new CategorySummary("Motos", "/catalog?category=Motos", 18),
            new CategorySummary("Voitures", "/catalog?category=Voitures", 22),
            new CategorySummary("Jet Skis", "/catalog?category=Jet-Skis", 10),
            new CategorySummary("Quads", "/catalog?category=Quads", 7),
            new CategorySummary("Pièces & Accessoires", "/catalog?category=Pièces", 15)
        );

        Double average = listingRepository.averagePrice();
        MarketSummary summary = new MarketSummary(
            (int) listingRepository.count(),
            1842,
            21,
            BigDecimal.valueOf(average == null ? 0 : average).setScale(2, RoundingMode.HALF_UP).toPlainString() + " DH"
        );

        return new HomeResponse(featured, latest, categories, summary);
    }

    public List<ListingResponse> publicListingsBySeller(Long sellerId) {
        User seller = userRepository.findById(sellerId).orElse(null);
        Instant now = Instant.now();
        return listingRepository.findBySellerIdOrderByCreatedAtDesc(sellerId).stream()
            .filter(this::isVisible)
            .map(listing -> toResponse(listing, seller, now))
            .toList();
    }

    private ListingResponse toResponse(Listing listing) {
        return toResponse(listing, sellerFor(listing), Instant.now());
    }

    private ListingResponse toResponse(Listing listing, User seller, Instant now) {
        return new ListingResponse(
            listing.getId(),
            listing.getTitle(),
            listing.getCategory(),
            listing.getSubcategory(),
            listing.getBrand(),
            listing.getModel(),
            listing.getYear(),
            listing.getMileage(),
            listing.getFuel(),
            listing.getTransmission(),
            listing.getCity(),
            listing.getCountryCode(),
            listing.getImageUrl(),
            listing.getStatus(),
            listing.getPrice(),
            listing.getSellerName(),
            phoneFor(listing),
            listing.getVerified(),
            listing.getSellerRating(),
            listing.getFeatured(),
            null,
            listing.getCreatedAt(),
            listing.getAvailability(),
            listing.getDescription(),
            listing.getSellerId(),
            listing.getShowPhone(),
            null,
            isPremium(seller, now) || boostedNow(listing),
            seller != null && seller.isSpeedshiftCertified(),
            storeIdFor(seller),
            seller != null ? seller.activeSubscription(now) : null,
            urgentNow(listing, now)
        );
    }

    private User sellerFor(Listing listing) {
        return listing.getSellerId() == null ? null : userRepository.findById(listing.getSellerId()).orElse(null);
    }

    private Map<Long, User> sellersFor(List<Listing> listings) {
        List<Long> ids = listings.stream().map(Listing::getSellerId).filter(Objects::nonNull).distinct().toList();
        return userRepository.findAllById(ids).stream().collect(Collectors.toMap(User::getId, Function.identity()));
    }

    public static final int FREE_LISTING_LIMIT = SubscriptionPlans.FREE_LISTING_LIMIT;

    public long activeListingCount(Long sellerId) {
        return listingRepository.countActiveBySeller(sellerId);
    }

    private void enforceListingLimit(User seller) {
        Integer limit = SubscriptionPlans.listingLimit(seller, Instant.now());
        if (limit == null) return;
        if (activeListingCount(seller.getId()) >= limit) {
            User.SubscriptionPlan plan = seller.activeSubscription(Instant.now());
            String current = plan == null ? "compte gratuit" : "offre " + SubscriptionPlans.label(plan);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Limite de " + limit + " annonces actives atteinte (" + current + "). Passez à l'offre supérieure pour publier davantage.");
        }
    }

    public static final long BOOST_DAYS = 7;

    private static boolean urgentNow(Listing listing, Instant now) {
        return listing.getUrgentUntil() != null && listing.getUrgentUntil().isAfter(now);
    }

    private boolean boostedNow(Listing listing) {
        return listing.getBoostedUntil() != null && listing.getBoostedUntil().isAfter(Instant.now());
    }

    @Transactional
    public void requestBoost(Long id, User actor, Integer days) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (!actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez booster que vos propres annonces.");
        }
        if (days == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Durée de boost invalide.");
        }
        int price = switch (days) {
            case 7 -> 20;
            case 15 -> 30;
            case 30 -> 40;
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Durée de boost invalide.");
        };
        String message = actor.getFirstName() + " " + actor.getLastName() + " (" + actor.getPhone() + ") demande un Boost " + price + " DH pour " + days + " jours pour l'annonce #" + id + " « " + listing.getTitle() + " ».";
        userRepository.findByRoleOrderByCreatedAtDesc(User.Role.ADMIN).forEach(admin ->
            notificationService.createNotification(admin.getId(),
                com.speedshift.api.entity.Notification.NotificationType.SYSTEM_ANNOUNCEMENT,
                "Demande de Boost", message, id, actor.getId(), "/listing/" + id));
    }

    public void requestPlan(User actor, User.SubscriptionPlan plan, SubscriptionPlans.Billing billing) {
        User.SubscriptionPlan wanted = plan == null ? User.SubscriptionPlan.PRO : plan;
        SubscriptionPlans.Billing period = billing == null ? SubscriptionPlans.Billing.MONTHLY : billing;
        if (period == SubscriptionPlans.Billing.TRIAL && wanted == User.SubscriptionPlan.PREMIUM) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'essai gratuit est réservé aux offres professionnelles.");
        }
        String label = SubscriptionPlans.label(wanted);
        String message = actor.getFirstName() + " " + actor.getLastName() + " (" + actor.getPhone() + ") demande l'offre "
            + label + " — " + SubscriptionPlans.priceText(wanted, period) + ".";
        userRepository.findByRoleOrderByCreatedAtDesc(User.Role.ADMIN).forEach(admin ->
            notificationService.createNotification(admin.getId(),
                com.speedshift.api.entity.Notification.NotificationType.SYSTEM_ANNOUNCEMENT,
                "Demande d'abonnement " + label, message, actor.getId(), actor.getId(), "/admin"));
    }

    public record ActiveBoost(Long id, String title, Long sellerId, java.time.Instant boostedUntil) {}

    public java.util.List<ActiveBoost> activeBoosts() {
        return listingRepository.findByBoostedUntilAfterOrderByBoostedUntilAsc(Instant.now()).stream()
            .map(item -> new ActiveBoost(item.getId(), item.getTitle(), item.getSellerId(), item.getBoostedUntil()))
            .toList();
    }

    @Transactional
    public void setBoost(Long id, Integer days) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (days == null || days <= 0) {
            listing.setBoostedUntil(null);
        } else {
            Instant now = Instant.now();
            Instant base = listing.getBoostedUntil() != null && listing.getBoostedUntil().isAfter(now) ? listing.getBoostedUntil() : now;
            listing.setBoostedUntil(base.plus(days, java.time.temporal.ChronoUnit.DAYS));
            if (listing.getSellerId() != null) {
                notificationService.createNotification(listing.getSellerId(),
                    com.speedshift.api.entity.Notification.NotificationType.SUBSCRIPTION_PROMOTION,
                    "Annonce boostée", "Votre annonce « " + listing.getTitle() + " » est boostée.", id, null, "/listing/" + id);
            }
        }
        listingRepository.save(listing);
    }

    private boolean isPremium(User seller, Instant now) {
        return seller != null && seller.boosted(now);
    }

    private String phoneFor(Listing listing) {
        return Boolean.FALSE.equals(listing.getShowPhone()) ? null : listing.getSellerPhone();
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private List<String> buildFeatures(Listing listing) {
        List<String> features = new ArrayList<>();
        if (listing.getFuel() != null) features.add(listing.getFuel());
        if (listing.getTransmission() != null) features.add(listing.getTransmission());
        if (listing.getYear() != null) features.add(listing.getYear() + " modèle");
        if (listing.getMileage() != null) features.add(String.format("%s km", listing.getMileage()));
        if (listing.getVerified() != null && listing.getVerified()) features.add("Vendeur vérifié");
        return features;
    }

    private Map<String, String> buildSpecs(Listing listing) {
        Map<String, String> specs = new java.util.LinkedHashMap<>();
        putIfPresent(specs, "Catégorie", listing.getCategory());
        putIfPresent(specs, "Marque", listing.getBrand());
        putIfPresent(specs, "Modèle", listing.getModel());
        putIfPresent(specs, "Année", listing.getYear() == null ? null : String.valueOf(listing.getYear()));
        putIfPresent(specs, "Kilométrage", listing.getMileage() == null ? null : listing.getMileage() + " km");
        putIfPresent(specs, "Transmission", listing.getTransmission());
        putIfPresent(specs, "Carburant", listing.getFuel());
        putIfPresent(specs, "Localisation", listing.getCity());
        return specs;
    }

    private void putIfPresent(Map<String, String> map, String key, String value) {
        if (value != null && !value.isBlank()) map.put(key, value);
    }

}
