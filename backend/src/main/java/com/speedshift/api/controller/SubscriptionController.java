package com.speedshift.api.controller;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.SubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/subscriptions")
@PreAuthorize("isAuthenticated()")
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/info")
    public ResponseEntity<SubscriptionDtos.SubscriptionInfoResponse> getSubscriptionInfo(
        @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(subscriptionService.getSubscriptionInfo(user));
    }

    @PostMapping("/subscribe")
    public ResponseEntity<SubscriptionDtos.SubscriptionResponse> subscribePremium(
        @AuthenticationPrincipal User user,
        @Valid @RequestBody SubscriptionDtos.SubscribeRequest request
    ) {
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "L'abonnement est activé par un administrateur après paiement.");
    }
}
