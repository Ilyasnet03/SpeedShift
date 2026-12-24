package com.speedshift.api.controller;

import com.speedshift.api.entity.User;
import com.speedshift.api.service.DealerStoreService;
import com.speedshift.api.service.ListingOptionService;
import com.speedshift.api.service.ProReportService;
import com.speedshift.api.service.DealerStoreService.*;
import com.speedshift.api.service.ReferralService;
import com.speedshift.api.service.ReferralService.ReferralInfo;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class GrowthController {
    private final ReferralService referrals;
    private final DealerStoreService stores;
    private final com.speedshift.api.service.ListingService listings;
    private final ListingOptionService options;
    private final ProReportService reports;

    public GrowthController(ReferralService referrals, DealerStoreService stores, com.speedshift.api.service.ListingService listings,
                            ListingOptionService options, ProReportService reports,
                            com.speedshift.api.security.ActionLimiter limits) {
        this.limits = limits;
        this.referrals = referrals;
        this.stores = stores;
        this.listings = listings;
        this.options = options;
        this.reports = reports;
    }

    private final com.speedshift.api.security.ActionLimiter limits;

    public record OptionRequest(ListingOptionService.ListingOption option, Integer days) {}

    @PostMapping("/listings/{id}/option-request")
    public org.springframework.http.ResponseEntity<Void> requestOption(@PathVariable Long id, @RequestBody OptionRequest request,
                                                                       @AuthenticationPrincipal User user) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.ADMIN_REQUEST);
        options.request(id, user, request.option());
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @PatchMapping("/admin/listings/{id}/options")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public org.springframework.http.ResponseEntity<Void> applyOption(@PathVariable Long id, @RequestBody OptionRequest request) {
        options.apply(id, request.option(), request.days());
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @GetMapping("/pro/report")
    public ProReportService.ProReport proReport(@AuthenticationPrincipal User user) {
        return reports.reportFor(user);
    }

    public record BoostRequest(Integer days) {}

    @PatchMapping("/admin/listings/{id}/boost")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public org.springframework.http.ResponseEntity<Void> boost(@PathVariable Long id, @RequestBody BoostRequest request) {
        listings.setBoost(id, request.days());
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @GetMapping("/admin/boosts")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public java.util.List<com.speedshift.api.service.ListingService.ActiveBoost> activeBoosts() {
        return listings.activeBoosts();
    }

    @GetMapping("/referral")
    public ReferralInfo referral(@AuthenticationPrincipal User user) {
        return referrals.info(user);
    }

    public record PlanRequest(User.SubscriptionPlan plan, com.speedshift.api.service.SubscriptionPlans.Billing billing) {}

    @GetMapping("/pro")
    public ProStatus pro(@AuthenticationPrincipal User user) {
        return stores.status(user);
    }

    @PostMapping("/pro/request")
    public org.springframework.http.ResponseEntity<Void> requestPro(@AuthenticationPrincipal User user,
                                                                    @RequestBody(required = false) PlanRequest request) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.ADMIN_REQUEST);
        listings.requestPlan(user, request == null ? null : request.plan(), request == null ? null : request.billing());
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @PutMapping("/pro/store")
    public StoreResponse saveStore(@AuthenticationPrincipal User user, @Valid @RequestBody StoreRequest request) {
        return stores.save(user, request);
    }

    /** Vérifie un lien de boutique (forme normalisée + disponibilité) pendant la saisie. */
    @GetMapping("/pro/store/slug-check")
    public com.speedshift.api.service.DealerStoreService.SlugCheck checkStoreSlug(@AuthenticationPrincipal User user,
                                                                               @org.springframework.web.bind.annotation.RequestParam String value) {
        return stores.checkSlug(user, value);
    }

    /** Boutique publique : {key} est le lien propre (garage-atlas) ou l'ancien identifiant numérique. */
    @GetMapping("/public/stores/{key}")
    public PublicStore store(@PathVariable String key) {
        return stores.publicStore(key);
    }
}
