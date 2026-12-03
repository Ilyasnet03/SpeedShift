package com.speedshift.api.controller;

import com.speedshift.api.entity.User;
import com.speedshift.api.service.DealerStoreService;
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

    public GrowthController(ReferralService referrals, DealerStoreService stores, com.speedshift.api.service.ListingService listings) {
        this.referrals = referrals;
        this.stores = stores;
        this.listings = listings;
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

    @GetMapping("/pro")
    public ProStatus pro(@AuthenticationPrincipal User user) {
        return stores.status(user);
    }

    @PostMapping("/pro/request")
    public org.springframework.http.ResponseEntity<Void> requestPro(@AuthenticationPrincipal User user) {
        listings.requestPro(user);
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @PutMapping("/pro/store")
    public StoreResponse saveStore(@AuthenticationPrincipal User user, @Valid @RequestBody StoreRequest request) {
        return stores.save(user, request);
    }

    @GetMapping("/public/stores/{id}")
    public PublicStore store(@PathVariable Long id) {
        return stores.publicStore(id);
    }
}
