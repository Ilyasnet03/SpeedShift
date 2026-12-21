package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** Interaction d'un visiteur avec un véhicule de location : fiche ouverte, WhatsApp, appel ou e-mail. */
@Entity
@Table(name = "rental_events")
@Getter
@Setter
public class RentalEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "vehicle_id", nullable = false)
    private Long vehicleId;
    @Column(name = "agency_id", nullable = false)
    private Long agencyId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Type type;
    @Column(nullable = false)
    private LocalDateTime createdAt;

    public enum Type { VIEW, WHATSAPP, CALL, EMAIL }
}
