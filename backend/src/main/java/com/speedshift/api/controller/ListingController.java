package com.speedshift.api.controller;

import com.speedshift.api.dto.ListingDtos.CreateListingRequest;
import com.speedshift.api.dto.ListingDtos.HomeResponse;
import com.speedshift.api.dto.ListingDtos.ListingDetailResponse;
import com.speedshift.api.dto.ListingDtos.ListingPage;
import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.repository.ListingSearchRepository;
import java.math.BigDecimal;
import com.speedshift.api.dto.ListingDtos.ListingStatusRequest;
import com.speedshift.api.service.ListingService;
import com.speedshift.api.service.ListingEventService;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.ListingView;
import com.speedshift.api.repository.ListingViewRepository;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.access.prepost.PreAuthorize;

import java.util.List;

@RestController
@RequestMapping("/api")
public class ListingController {

    private final ListingService listingService;
    private final com.speedshift.api.service.ReferralService referralService;

    private final ListingViewRepository listingViewRepository;

    private final ListingEventService eventService;

    private final com.speedshift.api.service.SubscriptionBoostService boostService;

    private final com.speedshift.api.security.RateLimiter rateLimiter;
    private final com.speedshift.api.security.ActionLimiter actionLimiter;

    public ListingController(ListingService listingService, ListingViewRepository listingViewRepository, ListingEventService eventService,
        com.speedshift.api.service.ReferralService referralService, com.speedshift.api.service.SubscriptionBoostService boostService,
        com.speedshift.api.security.RateLimiter rateLimiter, com.speedshift.api.security.ActionLimiter actionLimiter) {
        this.rateLimiter = rateLimiter;
        this.actionLimiter = actionLimiter;
        this.referralService = referralService;
        this.boostService = boostService;
        this.listingService = listingService;
        this.listingViewRepository = listingViewRepository;
        this.eventService = eventService;
    }

    @GetMapping("/health")
    public ResponseEntity<String> health() {
        return ResponseEntity.ok("SpeedShift API is running");
    }

    @GetMapping("/home")
    public ResponseEntity<HomeResponse> home() {
        return ResponseEntity.ok(listingService.getHomePage());
    }

    /**
     * Catalogue paginé. Tous les filtres sont appliqués par la base ;
     * {@code ids} (au plus 100) sert à charger des favoris.
     */
    @GetMapping("/listings")
    public ResponseEntity<ListingPage> getListings(
        @RequestParam(required = false) String category,
        @RequestParam(required = false) String city,
        @RequestParam(required = false) String query,
        @RequestParam(defaultValue = "featured") String sort,
        @RequestParam(required = false) BigDecimal priceMin,
        @RequestParam(required = false) BigDecimal priceMax,
        @RequestParam(required = false) Integer yearMin,
        @RequestParam(required = false) Integer yearMax,
        @RequestParam(required = false) Integer mileageMax,
        @RequestParam(required = false) String fuel,
        @RequestParam(required = false) String transmission,
        @RequestParam(required = false) String availability,
        @RequestParam(required = false) List<Long> ids,
        @RequestParam(required = false) Long seed,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "" + ListingService.DEFAULT_PAGE_SIZE) int size
    ) {
        if (ids != null && ids.size() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "100 identifiants au maximum.");
        }
        // Tri « random » : la graine du visiteur garde le même mélange d'une page à l'autre.
        String order = ListingSearchRepository.RANDOM.equals(sort) && seed != null ? sort + ":" + seed : sort;
        var criteria = new ListingSearchRepository.Criteria(category, city, query, order, priceMin, priceMax,
            yearMin, yearMax, mileageMax, fuel, transmission, availability, ids, false);
        return ResponseEntity.ok(listingService.searchListings(criteria, page, size));
    }

    @GetMapping("/listings/mine")
    public ResponseEntity<List<ListingResponse>> getMyListings(@AuthenticationPrincipal User seller) {
        return ResponseEntity.ok(listingService.getMyListings(seller));
    }

    @DeleteMapping("/listings/{id}")
    public ResponseEntity<Void> deleteOwnListing(
        @PathVariable Long id,
        @AuthenticationPrincipal User actor
    ) {
        listingService.deleteListing(id, actor);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/listings")
    public ResponseEntity<ListingResponse> createListing(
        @Valid @RequestBody CreateListingRequest request,
        @AuthenticationPrincipal User seller
    ) {
        ListingResponse created = listingService.createListing(request, seller);
        referralService.onListingPublished(seller);
        return ResponseEntity.ok(created);
    }

    /** Crée un brouillon (enregistrement automatique du formulaire de publication). */
    @PostMapping("/listings/drafts")
    public ResponseEntity<ListingResponse> createDraft(@Valid @RequestBody com.speedshift.api.dto.ListingDtos.DraftRequest request,
                                                       @AuthenticationPrincipal User seller) {
        return ResponseEntity.ok(listingService.saveDraft(null, request, seller));
    }

    @PutMapping("/listings/drafts/{id}")
    public ResponseEntity<ListingResponse> saveDraft(@PathVariable Long id,
                                                     @Valid @RequestBody com.speedshift.api.dto.ListingDtos.DraftRequest request,
                                                     @AuthenticationPrincipal User seller) {
        return ResponseEntity.ok(listingService.saveDraft(id, request, seller));
    }

    /** Publie un brouillon : mêmes contrôles qu'une nouvelle annonce. */
    @PostMapping("/listings/drafts/{id}/publish")
    public ResponseEntity<ListingResponse> publishDraft(@PathVariable Long id, @Valid @RequestBody CreateListingRequest request,
                                                        @AuthenticationPrincipal User seller) {
        ListingResponse published = listingService.publishDraft(id, request, seller);
        referralService.onListingPublished(seller);
        return ResponseEntity.ok(published);
    }

    @PostMapping("/listings/{id}/boost-request")
    public ResponseEntity<Void> requestBoost(@PathVariable Long id, @RequestBody(required = false) BoostRequest request, @AuthenticationPrincipal User actor) {
        actionLimiter.check(actor, com.speedshift.api.security.ActionLimiter.Action.ADMIN_REQUEST);
        listingService.requestBoost(id, actor, request == null ? 7 : request.days());
        return ResponseEntity.noContent().build();
    }

    public record BoostRequest(Integer days) {}

    /** Autres annonces d'un vendeur abonné (vide sans abonnement actif). */
    @GetMapping("/public/sellers/{sellerId}/listings")
    public List<ListingResponse> subscriberListings(@PathVariable Long sellerId,
                                                    @RequestParam(required = false) Long exclude,
                                                    @RequestParam(defaultValue = "12") int limit) {
        return listingService.subscriberListings(sellerId, exclude, limit);
    }

    @GetMapping("/public/listings/{id}/similar")
    public List<ListingResponse> similarListings(@PathVariable Long id, @RequestParam(defaultValue = "8") int limit) {
        return listingService.similarListings(id, limit);
    }

    /** Quota d'annonces boostées de l'abonné connecté. */
    @GetMapping("/subscriptions/boosts")
    public com.speedshift.api.service.SubscriptionBoostService.BoostStatus boostStatus(@AuthenticationPrincipal User actor) {
        return boostService.status(actor);
    }

    public record SubscriptionBoostRequest(boolean boosted) {}

    /** Choisit ou retire une annonce boostée par l'abonnement. */
    @PutMapping("/listings/{id}/subscription-boost")
    public com.speedshift.api.service.SubscriptionBoostService.BoostStatus setSubscriptionBoost(@PathVariable Long id,
            @RequestBody SubscriptionBoostRequest request, @AuthenticationPrincipal User actor) {
        return boostService.set(id, actor, request.boosted());
    }

    @PutMapping("/listings/{id}")
    public ResponseEntity<ListingResponse> updateListing(
        @PathVariable Long id,
        @Valid @RequestBody CreateListingRequest request,
        @AuthenticationPrincipal User actor
    ) {
        return ResponseEntity.ok(listingService.updateListing(id, request, actor));
    }

    @PatchMapping("/listings/{id}/status")
    public ResponseEntity<ListingResponse> updateListingStatus(
        @PathVariable Long id,
        @Valid @RequestBody ListingStatusRequest request,
        @AuthenticationPrincipal User actor
    ) {
        return ResponseEntity.ok(listingService.updateListingStatus(id, request.status(), actor));
    }

    @PostMapping("/listings/{id}/archive")
    public ResponseEntity<ListingResponse> archiveListing(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        return ResponseEntity.ok(listingService.archiveListing(id, actor));
    }

    @PostMapping("/listings/{id}/unarchive")
    public ResponseEntity<ListingResponse> unarchiveListing(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        return ResponseEntity.ok(listingService.unarchiveListing(id, actor));
    }

    @GetMapping("/listings/{id}")
    public ResponseEntity<ListingDetailResponse> getListing(@PathVariable Long id, @AuthenticationPrincipal User viewer,
                                                            jakarta.servlet.http.HttpServletRequest http) {
        ListingDetailResponse detail = listingService.getListingById(id);
        // Une vue par visiteur et par annonce toutes les 10 minutes : recharger la page en boucle ne gonfle plus le compteur.
        String visitor = viewer != null ? "u" + viewer.getId()
            : com.speedshift.api.security.RateLimitFilter.clientIp(http) + "|" + java.util.Objects.hashCode(http.getHeader("User-Agent"));
        if (rateLimiter.tryAcquire("listing-view:" + visitor + ":" + id, 1, java.time.Duration.ofMinutes(10)) == 0) {
            eventService.recordView(id, detail.sellerId(), viewer);
            if (viewer != null) {
                listingViewRepository.save(new ListingView(id, viewer.getId()));
            }
        }
        return ResponseEntity.ok(detail);
    }

    @PostMapping("/listings/{id}/renew")
    public ResponseEntity<ListingResponse> renewListing(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        throw new ResponseStatusException(HttpStatus.GONE, "L'expiration des annonces est désactivée.");
    }

    @PostMapping("/listings/renew-all")
    public ResponseEntity<RenewAllResponse> renewAllExpiredListings(@AuthenticationPrincipal User seller) {
        throw new ResponseStatusException(HttpStatus.GONE, "L'expiration des annonces est désactivée.");
    }

    @GetMapping("/listings/renew-all")
    public ResponseEntity<ExpiredListingsResponse> countExpiredListings(@AuthenticationPrincipal User seller) {
        return ResponseEntity.ok(new ExpiredListingsResponse(0));
    }

    public record RenewAllResponse(int renewedCount) {}
    public record ExpiredListingsResponse(int expiredCount) {}

    @GetMapping("/admin/listings/pending")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ListingResponse>> pendingListings() {
        return ResponseEntity.ok(listingService.getPendingListings());
    }

    @PatchMapping("/admin/listings/{id}/publish")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ListingResponse> publishListing(@PathVariable Long id) {
        return ResponseEntity.ok(listingService.publishListing(id));
    }
}
