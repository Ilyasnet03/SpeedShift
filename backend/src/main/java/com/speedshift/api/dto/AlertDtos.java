package com.speedshift.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class AlertDtos {
    private AlertDtos() {}

    public record FavoriteIds(List<Long> ids) {}

    public record FavoritesSync(@NotNull @Size(max = 500) List<@NotNull Long> ids) {}

    public record SavedSearchRequest(
        @Size(max = 80) String category,
        @Size(max = 120) String city,
        @Size(max = 120) String query,
        @DecimalMin("0") @DecimalMax("9999999999") BigDecimal priceMin,
        @DecimalMin("0") @DecimalMax("9999999999") BigDecimal priceMax
    ) {}

    public record SavedSearchResponse(
        Long id,
        String category,
        String city,
        String query,
        BigDecimal priceMin,
        BigDecimal priceMax,
        String label,
        LocalDateTime createdAt
    ) {}

    public record AccountDeletionRequest(@NotNull @Size(min = 1, max = 200) String password) {}
}
