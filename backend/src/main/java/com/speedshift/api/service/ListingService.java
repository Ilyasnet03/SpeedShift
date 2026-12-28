package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.CategorySummary;
import com.speedshift.api.dto.ListingDtos.CreateListingRequest;
import com.speedshift.api.dto.ListingDtos.DraftRequest;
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

    /** Alertes de recherche et baisses de prix (absent dans les tests unitaires qui construisent le service à la main). */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AlertService alerts;

    private Listing announcePublished(Listing listing) {
        if (alerts != null) alerts.listingPublished(listing);
        return listing;
    }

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
        if (isDraft(listing)) {
            notificationService.clearDraftReminders(List.of(listing.getId()));
        }
        listingRepository.delete(listing);
    }

    @Transactional
    public ListingResponse createListing(CreateListingRequest request, User seller) {
        if (request.imageUrl() == null || request.imageUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Au moins une photo est obligatoire.");
        }
        ImageUrls.requireAllowedListingImages(request.imageUrl(), null);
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

        return toResponse(announcePublished(listingRepository.save(listing)));
    }

    @Transactional
    public ListingResponse updateListing(Long id, CreateListingRequest request, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres annonces.");
        }
        if (isDraft(listing)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce brouillon se publie depuis la page de publication.");
        }
        java.math.BigDecimal oldPrice = listing.getPrice();
        applyRequest(listing, request);
        if (alerts != null) alerts.priceChanged(listing, oldPrice);
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    private void applyRequest(Listing listing, CreateListingRequest request) {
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
            ImageUrls.requireAllowedListingImages(request.imageUrl(), listing.getImageUrl());
            listing.setImageUrl(request.imageUrl());
        }
    }

    // ---------- Brouillons ----------

    /** Au-delà, il faut publier ou supprimer des brouillons avant d'en commencer un autre. */
    public static final int MAX_DRAFTS = 20;
    /** Un brouillon non modifié depuis ce délai est supprimé (voir {@link DraftCleanupJob}). */
    public static final int DRAFT_LIFETIME_DAYS = 5;
    private static final BigDecimal MAX_PRICE = new BigDecimal("9999999999.99");

    /**
     * Crée (id null) ou met à jour un brouillon. Appelé automatiquement pendant la saisie :
     * un formulaire abandonné en cours de route reste disponible dans « Mes annonces ».
     */
    @Transactional
    public ListingResponse saveDraft(Long id, DraftRequest request, User seller) {
        LocalDateTime now = LocalDateTime.now();
        Listing listing;
        if (id == null) {
            if (listingRepository.countDraftsBySeller(seller.getId()) >= MAX_DRAFTS) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Vous avez déjà " + MAX_DRAFTS + " brouillons. Publiez ou supprimez-en un avant d'en commencer un nouveau.");
            }
            listing = Listing.builder()
                .title("")
                .category("Motos")
                .countryCode("MA")
                .price(BigDecimal.ZERO)
                .status("draft")
                .sellerId(seller.getId())
                .verified(false)
                .sellerRating(BigDecimal.ZERO)
                .views(0)
                .featured(false)
                .expiryReminderSent(false)
                .showPhone(true)
                .createdAt(now)
                .build();
        } else {
            listing = ownedDraft(id, seller);
        }
        applyDraft(listing, request);
        listing.setSellerName((seller.getFirstName() + " " + seller.getLastName()).trim());
        listing.setSellerPhone(seller.getPhone());
        listing.setUpdatedAt(now);
        // Le brouillon a été repris : le prochain rappel ne partira qu'après 24 h de nouvelle inactivité.
        listing.setDraftRemindedAt(null);
        return toResponse(listingRepository.save(listing), seller, Instant.now());
    }

    /** Publie un brouillon avec les règles complètes d'une nouvelle annonce (champs obligatoires, photo, quota). */
    @Transactional
    public ListingResponse publishDraft(Long id, CreateListingRequest request, User seller) {
        Listing listing = ownedDraft(id, seller);
        if (request.imageUrl() == null || request.imageUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Au moins une photo est obligatoire.");
        }
        enforceListingLimit(seller);
        applyRequest(listing, request);
        if (request.showPhone() == null) listing.setShowPhone(true);
        LocalDateTime now = LocalDateTime.now();
        listing.setStatus("published");
        listing.setSellerName((seller.getFirstName() + " " + seller.getLastName()).trim());
        listing.setSellerPhone(seller.getPhone());
        listing.setCreatedAt(now);
        listing.setUpdatedAt(now);
        listing.setDraftRemindedAt(null);
        notificationService.clearDraftReminders(List.of(listing.getId()));
        return toResponse(announcePublished(listingRepository.save(listing)), seller, Instant.now());
    }

    private Listing ownedDraft(Long id, User seller) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Brouillon introuvable."));
        if (!seller.getId().equals(listing.getSellerId())) {
            // Même réponse qu'un identifiant inexistant : on ne confirme pas l'existence des brouillons des autres.
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Brouillon introuvable.");
        }
        if (!isDraft(listing)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette annonce est déjà publiée.");
        }
        return listing;
    }

    private void applyDraft(Listing listing, DraftRequest request) {
        listing.setTitle(request.title() == null ? "" : request.title().trim());
        if (request.category() != null) listing.setCategory(request.category());
        listing.setBrand(clean(request.brand()));
        listing.setModel(clean(request.model()));
        listing.setYear(request.year() != null && request.year() > 0 && request.year() < 10000 ? request.year() : null);
        listing.setMileage(request.mileage() != null && request.mileage() >= 0 ? request.mileage() : null);
        listing.setFuel(clean(request.fuel()));
        listing.setTransmission(clean(request.transmission()));
        listing.setCity(clean(request.city()));
        BigDecimal price = request.price();
        listing.setPrice(price == null || price.signum() < 0 || price.compareTo(MAX_PRICE) > 0
            ? BigDecimal.ZERO : price.setScale(2, RoundingMode.HALF_UP));
        ImageUrls.requireAllowedListingImages(request.imageUrl(), listing.getImageUrl());
        listing.setImageUrl(request.imageUrl() == null || request.imageUrl().isBlank() ? null : request.imageUrl());
        listing.setDescription(request.description() == null || request.description().isBlank() ? null : request.description());
        listing.setAvailability("Pièces & Accessoires".equals(listing.getCategory())
            ? (request.availability() == null ? "DISPONIBLE" : request.availability()) : null);
        listing.setShowPhone(request.showPhone() == null || request.showPhone());
    }

    static boolean isDraft(Listing listing) {
        return "draft".equalsIgnoreCase(listing.getStatus());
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
        String next = status.toLowerCase(java.util.Locale.ROOT);
        // Une annonce vendue ne compte plus dans le quota : la remettre en ligne reprend une place,
        // sinon « Vendue → nouvelle annonce → Publiée » permettrait de dépasser la limite de l'offre.
        if ("sold".equalsIgnoreCase(listing.getStatus()) && !"sold".equals(next) && actor.getRole() != User.Role.ADMIN) {
            enforceListingLimit(actor);
        }
        listing.setStatus(next);
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    /** Le vendeur retire son annonce du site sans la supprimer : il la retrouve dans « Archivées ». */
    @Transactional
    public ListingResponse archiveListing(Long id, User actor) {
        Listing listing = ownedListing(id, actor);
        if (!isPublic(listing.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seule une annonce en ligne, réservée ou vendue peut être archivée.");
        }
        listing.setArchivedFrom(listing.getStatus().toLowerCase(java.util.Locale.ROOT));
        listing.setStatus("archived");
        // Libère la place de boost d'abonnement : elle pourra servir à une autre annonce.
        listing.setSubscriptionBoost(false);
        listing.setSubscriptionBoostedAt(null);
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    /** Remet l'annonce dans son statut d'avant l'archivage (en ligne, réservée ou vendue). */
    @Transactional
    public ListingResponse unarchiveListing(Long id, User actor) {
        Listing listing = ownedListing(id, actor);
        String previous = listing.getArchivedFrom();
        if (!"archived".equalsIgnoreCase(listing.getStatus()) || previous == null || !isPublic(previous)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Cette annonce a été retirée par la modération : contactez le support pour la remettre en ligne.");
        }
        // Une annonce en ligne ou réservée reprend une place dans le quota de l'offre.
        if (!"sold".equals(previous) && actor.getRole() != User.Role.ADMIN) {
            enforceListingLimit(actor);
        }
        listing.setStatus(previous);
        listing.setArchivedFrom(null);
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(listingRepository.save(listing));
    }

    private Listing ownedListing(Long id, User actor) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (actor.getRole() != User.Role.ADMIN && !actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que vos propres annonces.");
        }
        return listing;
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
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce en attente introuvable."));
        listing.setStatus("published");
        listing.setUpdatedAt(LocalDateTime.now());
        return toResponse(announcePublished(listingRepository.save(listing)));
    }

    public ListingDetailResponse getListingById(Long id) {
        // Même 404 pour une annonce inexistante, en brouillon, en attente ou supprimée : rien n'est révélé.
        Listing listing = listingRepository.findById(id)
            .filter(this::isVisible)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));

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
            highlightedNow(listing, seller, Instant.now()),
            seller != null && seller.isSpeedshiftCertified(),
            storeIdFor(seller),
            seller != null ? seller.activeSubscription(Instant.now()) : null,
            urgentNow(listing, Instant.now()),
            Boolean.TRUE.equals(listing.getSubscriptionBoost()),
            AlertService.visiblePreviousPrice(listing)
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
            (int) listingRepository.countExceptDrafts(),
            1842,
            21,
            BigDecimal.valueOf(average == null ? 0 : average).setScale(2, RoundingMode.HALF_UP).toPlainString() + " DH"
        );

        return new HomeResponse(featured, latest, categories, summary);
    }

    /**
     * Autres annonces en ligne d'un vendeur abonné (Premium, Pro, Pro+), affichées en bas de ses annonces :
     * annonces mises en avant d'abord, puis les plus récentes. Vide si le vendeur n'a pas d'abonnement actif.
     */
    public List<ListingResponse> subscriberListings(Long sellerId, Long excludeId, int limit) {
        User seller = userRepository.findById(sellerId).orElse(null);
        Instant now = Instant.now();
        if (seller == null || seller.activeSubscription(now) == null) return List.of();
        return listingRepository.findBySellerIdOrderByCreatedAtDesc(sellerId).stream()
            .filter(this::isVisible)
            .filter(listing -> !listing.getId().equals(excludeId))
            .sorted(java.util.Comparator.comparing((Listing listing) -> !highlightedNow(listing, seller, now)))
            .limit(Math.max(1, Math.min(limit, 24)))
            .map(listing -> toResponse(listing, seller, now))
            .toList();
    }

    /** Annonces similaires, affichées en bas d'une annonce publique. */
    public List<ListingResponse> similarListings(Long id, int limit) {
        Listing listing = listingRepository.findById(id).filter(this::isVisible).orElse(null);
        if (listing == null || listing.getCategory() == null || listing.getPrice() == null) return List.of();
        Instant now = Instant.now();
        // Les annonces d'un vendeur abonné ont déjà leur propre bandeau sur la page.
        User seller = sellerFor(listing);
        Long excludedSeller = seller != null && seller.activeSubscription(now) != null ? seller.getId() : -1L;
        List<Listing> found = listingRepository.findSimilar(id, listing.getCategory(), searchKey(listing.getBrand()), searchKey(listing.getModel()),
            listing.getPrice(), listing.getPrice().multiply(new BigDecimal("0.6")), listing.getPrice().multiply(new BigDecimal("1.5")),
            excludedSeller, org.springframework.data.domain.PageRequest.of(0, Math.max(1, Math.min(limit, 12))));
        Map<Long, User> sellers = sellersFor(found);
        return found.stream().map(item -> toResponse(item, sellers.get(item.getSellerId()), now)).toList();
    }

    private static String searchKey(String value) {
        // Une valeur impossible plutôt que vide : deux annonces sans marque ne sont pas « de la même marque ».
        return value == null || value.isBlank() ? "\u0001" : value.trim().toLowerCase(java.util.Locale.ROOT);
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
            // Pour un brouillon : date de suppression automatique s'il n'est pas repris d'ici là.
            isDraft(listing) && listing.getUpdatedAt() != null ? listing.getUpdatedAt().plusDays(DRAFT_LIFETIME_DAYS) : null,
            highlightedNow(listing, seller, now),
            seller != null && seller.isSpeedshiftCertified(),
            storeIdFor(seller),
            seller != null ? seller.activeSubscription(now) : null,
            urgentNow(listing, now),
            Boolean.TRUE.equals(listing.getSubscriptionBoost()),
            listing.getArchivedFrom(),
            AlertService.visiblePreviousPrice(listing)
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

    /**
     * Vérifie le quota d'annonces actives. Verrouille d'abord la ligne du vendeur (dans la transaction appelante) :
     * deux publications envoyées en même temps ne peuvent plus lire le même compte et dépasser la limite ensemble.
     */
    private void enforceListingLimit(User principal) {
        User seller = userRepository.findByIdForUpdate(principal.getId()).orElse(principal);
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

    @Transactional
    public void requestBoost(Long id, User actor, Integer days) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (!actor.getId().equals(listing.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez booster que vos propres annonces.");
        }
        rejectIfBoostedBySubscription(listing, actor);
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

    /** Même règle que le tri du catalogue : boost payant, annonce choisie par un abonné, ou abonné Pro+. */
    /** Annonce boostée par l'abonnement de son vendeur (choix Premium / Pro, ou toutes ses annonces en Pro+). */
    public static boolean boostedBySubscription(Listing listing, User seller, Instant now) {
        User.SubscriptionPlan plan = seller == null ? null : seller.activeSubscription(now);
        if (plan == null) return false;
        return plan == User.SubscriptionPlan.PRO_PLUS || Boolean.TRUE.equals(listing.getSubscriptionBoost());
    }

    /** Refuse une promotion payante sur une annonce déjà boostée par l'abonnement : elle n'apporterait rien. */
    public static void rejectIfBoostedBySubscription(Listing listing, User seller) {
        if (boostedBySubscription(listing, seller, Instant.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette annonce est déjà boostée par votre abonnement.");
        }
    }

    static boolean highlightedNow(Listing listing, User seller, Instant now) {
        if (listing.getBoostedUntil() != null && listing.getBoostedUntil().isAfter(now)) return true;
        User.SubscriptionPlan plan = seller == null ? null : seller.activeSubscription(now);
        if (plan == null) return false;
        return plan == User.SubscriptionPlan.PRO_PLUS || Boolean.TRUE.equals(listing.getSubscriptionBoost());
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
