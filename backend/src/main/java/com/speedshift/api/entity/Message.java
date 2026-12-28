package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "messages")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Message {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "sender_id", nullable = false)
    private Long senderId;

    @Column(nullable = false, length = 2000)
    private String body;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "read_at")
    private LocalDateTime readAt;

    /** Montant proposé en dirhams, seulement si le message est une offre. */
    @Column(name = "offer_amount", precision = 12, scale = 2)
    private java.math.BigDecimal offerAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "offer_status", length = 10)
    private OfferStatus offerStatus;

    /** REPLACED : une offre plus récente (nouvelle offre ou contre-offre) a pris sa place. */
    public enum OfferStatus { PENDING, ACCEPTED, DECLINED, REPLACED }
}
