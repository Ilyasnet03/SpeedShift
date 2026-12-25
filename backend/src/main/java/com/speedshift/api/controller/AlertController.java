package com.speedshift.api.controller;

import com.speedshift.api.dto.AlertDtos.FavoriteIds;
import com.speedshift.api.dto.AlertDtos.FavoritesSync;
import com.speedshift.api.dto.AlertDtos.SavedSearchRequest;
import com.speedshift.api.dto.AlertDtos.SavedSearchResponse;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.AlertService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Favoris du compte et alertes de recherche. */
@RestController
@RequestMapping("/api")
@PreAuthorize("isAuthenticated()")
public class AlertController {

    private final AlertService alerts;

    public AlertController(AlertService alerts) {
        this.alerts = alerts;
    }

    @GetMapping("/favorites")
    public FavoriteIds favorites(@AuthenticationPrincipal User user) {
        return new FavoriteIds(alerts.favoriteIds(user));
    }

    @PutMapping("/favorites/{listingId}")
    public FavoriteIds addFavorite(@AuthenticationPrincipal User user, @PathVariable Long listingId) {
        return new FavoriteIds(alerts.addFavorite(user, listingId));
    }

    @DeleteMapping("/favorites/{listingId}")
    public FavoriteIds removeFavorite(@AuthenticationPrincipal User user, @PathVariable Long listingId) {
        return new FavoriteIds(alerts.removeFavorite(user, listingId));
    }

    /** Envoie les favoris gardés sur l'appareil ; renvoie la liste complète du compte. */
    @PostMapping("/favorites/sync")
    public FavoriteIds syncFavorites(@AuthenticationPrincipal User user, @Valid @RequestBody FavoritesSync request) {
        return new FavoriteIds(alerts.syncFavorites(user, request.ids()));
    }

    @GetMapping("/saved-searches")
    public List<SavedSearchResponse> savedSearches(@AuthenticationPrincipal User user) {
        return alerts.savedSearches(user);
    }

    @PostMapping("/saved-searches")
    public ResponseEntity<SavedSearchResponse> createSavedSearch(@AuthenticationPrincipal User user, @Valid @RequestBody SavedSearchRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(alerts.createSavedSearch(user, request));
    }

    @DeleteMapping("/saved-searches/{id}")
    public ResponseEntity<Void> deleteSavedSearch(@AuthenticationPrincipal User user, @PathVariable Long id) {
        alerts.deleteSavedSearch(user, id);
        return ResponseEntity.noContent().build();
    }
}
