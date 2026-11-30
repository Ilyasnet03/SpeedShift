package com.speedshift.api.controller;

import com.speedshift.api.entity.User;
import com.speedshift.api.service.ListingService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/listings")
public class ListingController {

    private final ListingService listingService;

    public ListingController(ListingService listingService) {
        this.listingService = listingService;
    }

    // ✅ FAILLE #5 FIXÉE: Annotation @RateLimit ajoutée
    @PostMapping("/renew-all")
    @RateLimit(requestsPerMinute = 5)  // Max 5 renouvellements de masse par minute
    public ResponseEntity<RenewAllResponse> renewAllExpiredListings(
            @AuthenticationPrincipal User seller
    ) {
        int renewed = listingService.renewAllExpiredListings(seller);
        return ResponseEntity.ok(new RenewAllResponse(renewed));
    }

    public record RenewAllResponse(int renewedCount) {}
}
