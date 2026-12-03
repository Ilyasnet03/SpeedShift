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

    public GrowthController(ReferralService referrals, DealerStoreService stores) {
        this.referrals = referrals;
        this.stores = stores;
    }

    @GetMapping("/referral")
    public ReferralInfo referral(@AuthenticationPrincipal User user) {
        return referrals.info(user);
    }

    @GetMapping("/pro")
    public ProStatus pro(@AuthenticationPrincipal User user) {
        return stores.status(user);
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
