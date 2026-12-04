package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.CategorySummary;
import com.speedshift.api.dto.ListingDtos.CreateListingRequest;
import com.speedshift.api.dto.ListingDtos.HomeResponse;
import com.speedshift.api.dto.ListingDtos.ListingDetailResponse;
import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.dto.ListingDtos.MarketSummary;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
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
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ListingService {

    public static final long LISTING_LIFETIME_DAYS = 90;

    private final ListingRepository listingRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @org.springframework.beans.factory.annotation.Autowired
    private com.speedshift.api.repository.DealerStoreRepository dealerStores;

    private Long storeIdFor(User seller) {
        if (seller == null || dealerStores == null || seller.getProUntil() == null || !seller.getProUntil().isAfter(Instant.now())) return null;
        return dealerStores.findByOwnerId(seller.getId()).map(com.speedshift.api.entity.DealerStore::getId).orElse(null);
    }

    public ListingService(ListingRepository listingRepository, UserRepository userRepository, NotificationService notificationService) {
        this.listingRepository = listingRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public List<ListingResponse> getListings(String category, String city, String query, String sort) {
        List<Listing> listings = listingRepository.findAll().stream()
            .filter(this::isVisible)
            .filter(item -> category == null || category.isBlank() || item.getCategory().equalsIgnoreCase(category))
            .filter(item -> city == null || city.isBlank() || (item.getCity() != null && item.getCity().equalsIgnoreCase(city)))
            .filter(item -> query == null || query.isBlank() ||
                containsIgnoreCase(item.getTitle(), query) ||
                containsIgnoreCase(item.getBrand(), query) ||
                containsIgnoreCase(item.getModel(), query) ||
                containsIgnoreCase(item.getDescription(), query))
            .toList();

        Comparator<Listing> comparator = switch (sort == null ? "featured" : sort) {
            case "price_asc" -> Comparator.comparing(Listing::getPrice);
            case "price_desc" -> Comparator.comparing(Listing::getPrice).reversed();
            case "newest" -> Comparator.comparing(Listing::getCreatedAt).reversed();
            case "popular" -> Comparator.comparing(Listing::getViews).reversed();
            default -> Comparator.comparing(Listing::getFeatured, Comparator.nullsLast(Boolean::compareTo)).reversed();
        };

        Map<Long, User> sellers = sellersFor(listings);
        Instant now = Instant.now();
        return listings.stream()
            .sorted(premiumFirst(sellers, now).thenComparing(comparator))
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();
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
            .expiresAt(now.plusDays(LISTING_LIFETIME_DAYS))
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
        return isPublic(listing.getStatus())
            && (listing.getExpiresAt() == null || listing.getExpiresAt().isAfter(LocalDateTime.now()));
    }

    @Transactional
    public ListingResponse renewListing(Long id, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez renouveler que vos propres annonces.");
        }
        if (!isPublic(listing.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette annonce ne peut pas être renouvelée.");
        }
        listing.setExpiresAt(LocalDateTime.now().plusDays(LISTING_LIFETIME_DAYS));
        listing.setExpiryReminderSent(false);
        listing.setRenewalCount(listing.getRenewalCount() + 1);
        listing.setUpdatedAt(LocalDateTime.now());
        notifyRenewal(listing);
        return toResponse(listingRepository.save(listing));
    }

    public List<ListingResponse> getPendingListings() {
        List<Listing> pending = listingRepository.findAll().stream()
            .filter(item -> "pending".equalsIgnoreCase(item.getStatus()))
            .sorted(Comparator.comparing(Listing::getCreatedAt).reversed())
            .toList();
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
            listing.getViews(),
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
            seller != null ? seller.activeSubscription(Instant.now()) : null
        );
    }

    public HomeResponse getHomePage() {
        List<Listing> all = listingRepository.findAll();
        Map<Long, User> sellers = sellersFor(all);
        Instant now = Instant.now();
        Comparator<Listing> priority = premiumFirst(sellers, now)
            .thenComparing(Comparator.comparing(Listing::getCreatedAt).reversed());
        List<ListingResponse> featured = all.stream()
            .filter(this::isVisible)
            .filter(item -> Boolean.TRUE.equals(item.getFeatured()) || boostedNow(item) || isPremium(sellers.get(item.getSellerId()), now))
            .sorted(priority)
            .limit(4)
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();

        List<ListingResponse> latest = all.stream()
            .filter(this::isVisible)
            .sorted(priority)
            .limit(6)
            .map(listing -> toResponse(listing, sellers.get(listing.getSellerId()), now))
            .toList();

        List<CategorySummary> categories = List.of(
            new CategorySummary("Motos", "/catalog?category=Motos", 18),
            new CategorySummary("Voitures", "/catalog?category=Voitures", 22),
            new CategorySummary("Jet Skis", "/catalog?category=Jet-Skis", 10),
            new CategorySummary("Quads", "/catalog?category=Quads", 7),
            new CategorySummary("Pièces & Accessoires", "/catalog?category=Pièces", 15)
        );

        MarketSummary summary = new MarketSummary(
            all.size(),
            1842,
            21,
            all.stream().map(Listing::getPrice).filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(Math.max(all.stream().filter(item -> item.getPrice() != null).count(), 1)), 2, RoundingMode.HALF_UP)
                .toPlainString() + " DH"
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
            listing.getViews(),
            listing.getCreatedAt(),
            listing.getAvailability(),
            listing.getDescription(),
            listing.getSellerId(),
            listing.getShowPhone(),
            listing.getExpiresAt(),
            isPremium(seller, now) || boostedNow(listing),
            seller != null && seller.isSpeedshiftCertified(),
            storeIdFor(seller),
            seller != null ? seller.activeSubscription(now) : null
        );
    }

    private User sellerFor(Listing listing) {
        return listing.getSellerId() == null ? null : userRepository.findById(listing.getSellerId()).orElse(null);
    }

    private Map<Long, User> sellersFor(List<Listing> listings) {
        List<Long> ids = listings.stream().map(Listing::getSellerId).filter(Objects::nonNull).distinct().toList();
        return userRepository.findAllById(ids).stream().collect(Collectors.toMap(User::getId, Function.identity()));
    }

    public static final int FREE_LISTING_LIMIT = 7;

    private void enforceListingLimit(User seller) {
        if (seller.getRole() == User.Role.ADMIN || seller.boosted(Instant.now())) return;
        long active = listingRepository.findBySellerIdOrderByCreatedAtDesc(seller.getId()).stream()
            .filter(item -> item.getStatus() != null
                && List.of("published", "reserved", "pending").contains(item.getStatus().toLowerCase()))
            .count();
        if (active >= FREE_LISTING_LIMIT) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Limite de " + FREE_LISTING_LIMIT + " annonces atteinte. Passez Premium ou Pro pour publier davantage.");
        }
    }

    public static final long BOOST_DAYS = 7;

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

    public void requestPro(User actor) {
        String message = actor.getFirstName() + " " + actor.getLastName() + " (" + actor.getPhone() + ") demande l'abonnement Espace Pro (124 DH/mois).";
        userRepository.findByRoleOrderByCreatedAtDesc(User.Role.ADMIN).forEach(admin ->
            notificationService.createNotification(admin.getId(),
                com.speedshift.api.entity.Notification.NotificationType.SYSTEM_ANNOUNCEMENT,
                "Demande d'abonnement Pro", message, actor.getId(), actor.getId(), "/admin"));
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

    private Comparator<Listing> premiumFirst(Map<Long, User> sellers, Instant now) {
        return Comparator.comparing((Listing listing) -> boostedNow(listing) || isPremium(sellers.get(listing.getSellerId()), now)).reversed();
    }

    private String phoneFor(Listing listing) {
        return Boolean.FALSE.equals(listing.getShowPhone()) ? null : listing.getSellerPhone();
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private boolean containsIgnoreCase(String value, String query) {
        return value != null && value.toLowerCase().contains(query.toLowerCase());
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

    @Transactional
    public int renewAllExpiredListings(User seller) {
        LocalDateTime now = LocalDateTime.now();
        List<Listing> expiredListings = expiredListings(seller, now);
        for (Listing listing : expiredListings) {
            listing.setExpiresAt(now.plusDays(LISTING_LIFETIME_DAYS));
            listing.setExpiryReminderSent(false);
            listing.setRenewalCount(listing.getRenewalCount() + 1);
            listing.setUpdatedAt(now);
            notifyRenewal(listing);
        }

        listingRepository.saveAll(expiredListings);
        return expiredListings.size();
    }

    @Transactional
    public int countExpiredListings(User seller) {
        return expiredListings(seller, LocalDateTime.now()).size();
    }

    private List<Listing> expiredListings(User seller, LocalDateTime now) {
        return listingRepository.findBySellerIdOrderByCreatedAtDesc(seller.getId()).stream()
            .filter(listing -> isPublic(listing.getStatus()) &&
                listing.getExpiresAt() != null &&
                !listing.getExpiresAt().isAfter(now))
            .toList();
    }

    private void notifyRenewal(Listing listing) {
        if (listing.getSellerId() != null) {
            notificationService.createNotification(listing.getSellerId(),
                com.speedshift.api.entity.Notification.NotificationType.LISTING_RENEWED,
                "Annonce renouvelée", "Votre annonce \"" + listing.getTitle() + "\" a été renouvelée.",
                listing.getId(), null, "/listing/" + listing.getId());
        }
    }
}
