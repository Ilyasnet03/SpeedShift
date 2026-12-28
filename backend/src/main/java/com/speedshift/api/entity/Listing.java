package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "listings")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Listing {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String category;

    private String subcategory;

    private String brand;

    private String model;

    private Integer year;
    private Integer mileage;
    private String fuel;
    private String transmission;
    private String city;
    private String countryCode;
    private String conditionField;
    @Column(columnDefinition = "TEXT")
    private String imageUrl;
    private String thumbnailUrl;

    /** Facultatif : null = « Prix sur demande ». */
    private BigDecimal price;

    /** Prix avant la dernière baisse (affiché barré quelques jours) ; null sans baisse récente. */
    @Column(name = "previous_price", precision = 12, scale = 2)
    private BigDecimal previousPrice;

    @Column(name = "price_dropped_at")
    private LocalDateTime priceDroppedAt;

    private Integer enginePower;
    private Integer engineDisplacement;
    private String status;
    private String availability;
    /** Statut avant un archivage fait par le vendeur (null sinon, y compris pour un archivage de modération). */
    @Column(name = "archived_from", length = 20)
    private String archivedFrom;
    private String sellerName;
    private String sellerPhone;
    private Long sellerId;
    private Boolean verified;
    private BigDecimal sellerRating;
    private Integer views;
    @Builder.Default
    @Column(nullable = false)
    private long viewAdjustment = 0;
    private Boolean featured;
    private LocalDateTime expiresAt;
    private java.time.Instant boostedUntil;
    /** Annonce choisie par son vendeur abonné (Premium 2, Pro 4) pour être mise en avant. */
    @Builder.Default
    @Column(name = "subscription_boost", nullable = false)
    private Boolean subscriptionBoost = false;
    @Column(name = "subscription_boosted_at")
    private java.time.Instant subscriptionBoostedAt;
    /** « Remonter en tête » : remplace la date de publication pour le tri par récence. */
    private LocalDateTime bumpedAt;
    private java.time.Instant urgentUntil;
    /** Place dans la vitrine de la page d'accueil. */
    private java.time.Instant showcaseUntil;
    private Boolean expiryReminderSent;
    /** Brouillon : date du rappel « à terminer » (null tant qu'il n'est pas parti, remis à null à chaque modification). */
    private LocalDateTime draftRemindedAt;
    private Boolean showPhone;
    
    @Builder.Default
    @Column(nullable = false)
    private Integer renewalCount = 0;

    @Column(length = 2000)
    private String description;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;
}
