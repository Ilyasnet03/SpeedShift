package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Alerte de recherche : l'utilisateur est prévenu de chaque nouvelle annonce qui correspond. */
@Entity
@Table(name = "saved_searches")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SavedSearch {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(length = 80)
    private String category;

    @Column(length = 120)
    private String city;

    @Column(length = 120)
    private String query;

    @Column(precision = 12, scale = 2)
    private BigDecimal priceMin;

    @Column(precision = 12, scale = 2)
    private BigDecimal priceMax;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime lastNotifiedAt;
}
