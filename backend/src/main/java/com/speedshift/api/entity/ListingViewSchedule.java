package com.speedshift.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Entity
@Table(name = "listing_view_schedules")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ListingViewSchedule {
    @Id
    private Long listingId;

    @Column(nullable = false)
    private long target;

    @Column(nullable = false)
    private long amount;

    @Column(nullable = false)
    private long added;

    @Column(nullable = false)
    private Instant startedAt;

    @Column(nullable = false)
    private Instant endsAt;
}
