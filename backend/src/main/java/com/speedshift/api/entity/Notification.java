package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "notifications")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationType type;

    @Column(nullable = false)
    private String title;

    @Column(length = 2000, nullable = false)
    private String message;

    private Long relatedListingId;

    private Long relatedUserId;

    private String link;

    @Column(nullable = false)
    private boolean read = false;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime readAt;

    public enum NotificationType {
        LISTING_EXPIRED,
        LISTING_RENEWED,
        LISTING_SOLD,
        NEW_MESSAGE,
        SUBSCRIPTION_EXPIRED,
        SUBSCRIPTION_EXPIRING,
        SUBSCRIPTION_PROMOTION,
        SYSTEM_ANNOUNCEMENT,
        /** Brouillon d'annonce non modifié depuis 24 h. */
        DRAFT_REMINDER,
        /** Une annonce mise en favori a baissé de prix. */
        PRICE_DROP,
        /** Nouvelle annonce correspondant à une alerte de recherche. */
        SAVED_SEARCH_MATCH
    }
}
