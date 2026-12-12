package com.speedshift.api.repository;

import com.speedshift.api.entity.ListingViewSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ListingViewScheduleRepository extends JpaRepository<ListingViewSchedule, Long> {
    @Query("select s.listingId from ListingViewSchedule s where s.added < s.amount")
    List<Long> findActiveListingIds();

    @Query("select s.listingId from ListingViewSchedule s, Listing l where l.id = s.listingId and l.sellerId = :sellerId and s.added < s.amount")
    List<Long> findActiveListingIdsBySeller(@Param("sellerId") Long sellerId);
}
