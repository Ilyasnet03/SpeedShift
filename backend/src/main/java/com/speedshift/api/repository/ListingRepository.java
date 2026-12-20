package com.speedshift.api.repository;

import com.speedshift.api.entity.Listing;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface ListingRepository extends JpaRepository<Listing, Long> {
    List<Listing> findByBoostedUntilAfterOrderByBoostedUntilAsc(java.time.Instant now);
    List<Listing> findBySellerIdOrderByCreatedAtDesc(Long sellerId);

    List<Listing> findByStatusIgnoreCaseOrderByCreatedAtDesc(String status);

    @Query("select avg(l.price) from Listing l")
    Double averagePrice();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Listing l where l.id = :id")
    Optional<Listing> findLockedById(@Param("id") Long id);

    List<Listing> findTop5000ByStatusIgnoreCaseOrderByUpdatedAtDesc(String status);

    @Modifying
    @Query("update Listing l set l.sellerRating = :rating where l.sellerId = :sellerId")
    void updateSellerRating(@Param("sellerId") Long sellerId, @Param("rating") BigDecimal rating);

    @Modifying
    @Query("update Listing l set l.views = coalesce(l.views, 0) + 1 where l.id = :id")
    void incrementViews(@Param("id") Long id);

    @Modifying
    @Query("update Listing l set l.viewAdjustment = l.viewAdjustment + :amount where l.id = :id and l.viewAdjustment <= :maxBefore")
    int addViewAdjustment(@Param("id") Long id, @Param("amount") long amount, @Param("maxBefore") long maxBefore);

}
