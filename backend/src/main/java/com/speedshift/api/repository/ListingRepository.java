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

    /** Annonces qui occupent un emplacement du quota (publiées, réservées ou en attente). */
    @Query("select count(l) from Listing l where l.sellerId = :sellerId and lower(l.status) in ('published', 'reserved', 'pending')")
    long countActiveBySeller(@Param("sellerId") Long sellerId);

    /** Annonces en « Vitrine accueil » (publiées ou réservées), la plus récemment achetée d'abord. */
    @Query("select l from Listing l where l.showcaseUntil > :now and lower(l.status) in ('published', 'reserved') order by l.showcaseUntil desc")
    List<Listing> findShowcase(@Param("now") java.time.Instant now, org.springframework.data.domain.Pageable page);

    /** Annonce publiée la moins récemment remontée d'un vendeur (remontée automatique Pro). */
    @Query("select l from Listing l where l.sellerId = :sellerId and lower(l.status) = 'published' order by coalesce(l.bumpedAt, l.createdAt) asc, l.id asc")
    List<Listing> findOldestPublishedBySeller(@Param("sellerId") Long sellerId, org.springframework.data.domain.Pageable page);

    @Query("select avg(l.price) from Listing l")
    Double averagePrice();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Listing l where l.id = :id")
    Optional<Listing> findLockedById(@Param("id") Long id);

    List<Listing> findTop5000ByStatusIgnoreCaseOrderByUpdatedAtDesc(String status);

    @Modifying
    @Query("update Listing l set l.sellerName = :name, l.sellerPhone = :phone where l.sellerId = :sellerId")
    int updateSellerContact(@Param("sellerId") Long sellerId, @Param("name") String name, @Param("phone") String phone);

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
