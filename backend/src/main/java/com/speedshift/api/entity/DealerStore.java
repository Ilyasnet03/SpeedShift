package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "dealer_stores")
@Getter
@Setter
public class DealerStore {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false, unique = true)
    private User owner;

    @Column(nullable = false, length = 120)
    private String name;
    /** Lien public : /boutique/{slug} (minuscules, chiffres, tirets ; contient au moins une lettre). */
    @Column(length = 60, unique = true)
    private String slug;
    @Column(length = 1000)
    private String logo;
    @Column(nullable = false, length = 50)
    private String phone;
    @Column(nullable = false, length = 120)
    private String city;
    private String address;
    @Column(length = 2000)
    private String description;
}
