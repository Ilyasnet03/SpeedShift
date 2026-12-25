package com.speedshift.api.controller;

import com.speedshift.api.dto.ProfileDtos.ProfileResponse;
import com.speedshift.api.dto.ProfileDtos.ProfileUpdate;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/profile")
@PreAuthorize("isAuthenticated()")
public class ProfileController {

    private final ProfileService profileService;
    private final com.speedshift.api.service.AccountDeletionService accountDeletion;

    public ProfileController(ProfileService profileService, com.speedshift.api.service.AccountDeletionService accountDeletion) {
        this.profileService = profileService;
        this.accountDeletion = accountDeletion;
    }

    /** Suppression définitive du compte et de toutes ses données, après confirmation du mot de passe. */
    @DeleteMapping
    public org.springframework.http.ResponseEntity<Void> deleteAccount(@AuthenticationPrincipal User user,
            @Valid @RequestBody com.speedshift.api.dto.AlertDtos.AccountDeletionRequest request) {
        accountDeletion.deleteOwnAccount(user, request.password());
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @GetMapping
    public ProfileResponse get(@AuthenticationPrincipal User user) {
        return profileService.get(user);
    }

    @PutMapping
    public ProfileResponse update(@AuthenticationPrincipal User user, @Valid @RequestBody ProfileUpdate request) {
        return profileService.update(user, request);
    }

    /** Déconnecte tous les appareils : chaque jeton émis jusqu'ici devient invalide (téléphone perdu, session oubliée). */
    @PostMapping("/sessions/revoke")
    public org.springframework.http.ResponseEntity<Void> revokeSessions(@AuthenticationPrincipal User user) {
        profileService.revokeSessions(user);
        return org.springframework.http.ResponseEntity.noContent().build();
    }
}
