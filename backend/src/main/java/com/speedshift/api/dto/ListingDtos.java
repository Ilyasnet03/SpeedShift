package com.speedshift.api.dto;

import java.math.BigDecimal;
import java.util.List;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;

public class ListingDtos {

    public record CreateListingRequest(
        @NotBlank @Size(max = 255) String title,
        @NotBlank @Pattern(regexp = "Motos|Voitures|Jet Skis|Quads|Buggys|Pièces & Accessoires") String category,
        @Size(max = 100) String subcategory,
        @Size(max = 100) String brand,
        @Size(max = 100) String model,
        @Min(1886) @Max(2100) Integer year,
        @Min(0) Integer mileage,
        @Size(max = 60) String fuel,
        @Size(max = 60) String transmission,
        @Size(max = 120) String city,
        // Facultatif : sans prix, l'annonce affiche « Prix sur demande ».
        @DecimalMin("0.01") @DecimalMax("9999999999") BigDecimal price,
        // 10 photos Cloudinary tiennent largement dans 4 000 caractères ; l'ancienne limite (8 Mo) permettait de remplir la base.
        @Size(max = 4000) String imageUrl,
        @Size(max = 2000) String description,
        @Pattern(regexp = "DISPONIBLE|SUR_COMMANDE|RUPTURE") String availability,
        Boolean showPhone
    ) {}

    /**
     * Brouillon enregistré automatiquement pendant la saisie : tous les champs sont facultatifs
     * (le formulaire peut être à moitié rempli). Les règles complètes s'appliquent à la publication.
     */
    public record DraftRequest(
        @Size(max = 255) String title,
        @Pattern(regexp = "Motos|Voitures|Jet Skis|Quads|Buggys|Pièces & Accessoires") String category,
        @Size(max = 100) String brand,
        @Size(max = 100) String model,
        Integer year,
        Integer mileage,
        @Size(max = 60) String fuel,
        @Size(max = 60) String transmission,
        @Size(max = 120) String city,
        BigDecimal price,
        @Size(max = 4000) String imageUrl,
        @Size(max = 2000) String description,
        @Pattern(regexp = "DISPONIBLE|SUR_COMMANDE|RUPTURE") String availability,
        Boolean showPhone
    ) {}

    public record ListingResponse(
        Long id,
        String title,
        String category,
        String subcategory,
        String brand,
        String model,
        Integer year,
        Integer mileage,
        String fuel,
        String transmission,
        String city,
        String countryCode,
        String imageUrl,
        String status,
        BigDecimal price,
        String sellerName,
        String sellerPhone,
        Boolean verified,
        BigDecimal sellerRating,
        Boolean featured,
        Integer views,
        java.time.LocalDateTime createdAt,
        String availability,
        String description,
        Long sellerId,
        Boolean showPhone,
        java.time.LocalDateTime expiresAt,
        boolean sellerPremium,
        boolean sellerCertified,
        Long storeId,
        com.speedshift.api.entity.User.SubscriptionPlan sellerSubscription,
        boolean urgent,
        /** Annonce choisie par son vendeur abonné pour être boostée (Premium 2, Pro 4). */
        boolean subscriptionBoost,
        /** Statut d'origine d'une annonce archivée par son vendeur (restaurable) ; null sinon. */
        String archivedFrom,
        /** Prix avant une baisse récente (affiché barré) ; null sinon. */
        BigDecimal previousPrice
    ) {}

    /** Page de résultats du catalogue. {@code recentCount} : annonces de moins de 24 h (tri « À la une »). */
    public record ListingPage(
        List<ListingResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        long recentCount
    ) {}

    public record ListingStatusRequest(
        @NotBlank @Pattern(regexp = "PUBLISHED|RESERVED|SOLD") String status
    ) {}

    public record HomeResponse(
        List<ListingResponse> featured,
        List<ListingResponse> latest,
        List<CategorySummary> categories,
        MarketSummary summary
    ) {}

    public record CategorySummary(String name, String href, Integer count) {}

    public record MarketSummary(Integer listings, Integer activeUsers, Integer pendingModeration, String avgPrice) {}

    public record ListingDetailResponse(
        Long id,
        String title,
        String category,
        String subcategory,
        String brand,
        String model,
        Integer year,
        Integer mileage,
        String fuel,
        String transmission,
        String city,
        String countryCode,
        String imageUrl,
        String status,
        BigDecimal price,
        String sellerName,
        String sellerPhone,
        Boolean verified,
        BigDecimal sellerRating,
        Boolean featured,
        Integer views,
        String description,
        List<String> features,
        Map<String, String> specs,
        String availability,
        Long sellerId,
        Boolean showPhone,
        java.time.LocalDateTime createdAt,
        boolean sellerPremium,
        boolean sellerCertified,
        Long storeId,
        com.speedshift.api.entity.User.SubscriptionPlan sellerSubscription,
        boolean urgent,
        /** Annonce choisie par son vendeur abonné pour être boostée (Premium 2, Pro 4). */
        boolean subscriptionBoost,
        /** Prix avant une baisse récente (affiché barré) ; null sinon. */
        BigDecimal previousPrice
    ) {}

}
