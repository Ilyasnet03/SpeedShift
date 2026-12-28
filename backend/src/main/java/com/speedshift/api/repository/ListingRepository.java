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

    /** Annonces actives qu'un abonné a choisies pour être boostées. */
    @Query("select count(l) from Listing l where l.sellerId = :sellerId and l.subscriptionBoost = true and lower(l.status) in ('published', 'reserved')")
    long countSubscriptionBoosted(@Param("sellerId") Long sellerId);

    /** Annonces choisies pour le boost d'abonnement, la plus récemment choisie d'abord. */
    @Query("select l from Listing l where l.sellerId = :sellerId and l.subscriptionBoost = true and lower(l.status) in ('published', 'reserved') order by l.subscriptionBoostedAt desc nulls last, l.id desc")
    List<Listing> findSubscriptionBoosted(@Param("sellerId") Long sellerId);

    /** Annonce publiée la moins récemment remontée d'un vendeur (remontée automatique Pro). */
    @Query("select l from Listing l where l.sellerId = :sellerId and lower(l.status) = 'published' order by coalesce(l.bumpedAt, l.createdAt) asc, l.id asc")
    List<Listing> findOldestPublishedBySeller(@Param("sellerId") Long sellerId, org.springframework.data.domain.Pageable page);

    @Query("select avg(l.price) from Listing l where lower(coalesce(l.status, '')) <> 'draft'")
    Double averagePrice();

    /** Toutes les annonces sauf les brouillons (invisibles hors de « Mes annonces »). */
    @Query("select l from Listing l where lower(coalesce(l.status, '')) <> 'draft'")
    List<Listing> findAllExceptDrafts();

    @Query("select count(l) from Listing l where lower(coalesce(l.status, '')) <> 'draft'")
    long countExceptDrafts();

    @Query("select count(l) from Listing l where l.sellerId = :sellerId and lower(l.status) = 'draft'")
    long countDraftsBySeller(@Param("sellerId") Long sellerId);

    /** Brouillons non modifiés depuis {@code before} et pas encore rappelés à leur auteur. */
    @Query("select l from Listing l where lower(l.status) = 'draft' and l.updatedAt < :before and l.draftRemindedAt is null")
    List<Listing> findDraftsToRemind(@Param("before") java.time.LocalDateTime before);

    /** Brouillons non modifiés depuis {@code before} : à supprimer. */
    @Query("select l from Listing l where lower(l.status) = 'draft' and l.updatedAt < :before")
    List<Listing> findStaleDrafts(@Param("before") java.time.LocalDateTime before);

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

    /**
     * Annonces en vente proches d'une autre : même catégorie, et même marque ou prix voisin.
     * Même modèle d'abord, puis même marque, puis le prix le plus proche. {@code brand} et {@code model} en minuscules.
     */
    @Query("""
        select l from Listing l
        where lower(l.status) = 'published' and l.id <> :id and lower(l.category) = lower(:category)
          and (l.sellerId is null or l.sellerId <> :excludedSeller)
          and (lower(trim(l.brand)) = :brand or l.price between :min and :max)
        order by case when lower(trim(l.brand)) = :brand and lower(trim(l.model)) = :model then 0
                      when lower(trim(l.brand)) = :brand then 1 else 2 end,
                 abs(l.price - :price), l.id desc
        """)
    List<Listing> findSimilar(@Param("id") Long id, @Param("category") String category, @Param("brand") String brand, @Param("model") String model,
                              @Param("price") BigDecimal price, @Param("min") BigDecimal min, @Param("max") BigDecimal max,
                              @Param("excludedSeller") Long excludedSeller, org.springframework.data.domain.Pageable page);

    /**
     * Prix demandés pour le même modèle, à quelques années près, sans les annonces de {@code excludedSeller}.
     * {@code brand} et {@code model} en minuscules.
     */
    @Query("""
        select l.price from Listing l
        where lower(l.status) in ('published', 'reserved', 'sold') and lower(l.category) = lower(:category)
          and lower(trim(l.brand)) = :brand and lower(trim(l.model)) = :model and l.year between :minYear and :maxYear
          and l.price > 0 and (l.countryCode is null or l.countryCode = 'MA') and (l.sellerId is null or l.sellerId <> :excludedSeller)
        order by l.id desc
        """)
    List<BigDecimal> findComparablePrices(@Param("category") String category, @Param("brand") String brand, @Param("model") String model,
                                          @Param("minYear") int minYear, @Param("maxYear") int maxYear,
                                          @Param("excludedSeller") Long excludedSeller, org.springframework.data.domain.Pageable page);

    @Modifying
    @Query("update Listing l set l.views = coalesce(l.views, 0) + 1 where l.id = :id")
    void incrementViews(@Param("id") Long id);

    @Modifying
    @Query("update Listing l set l.viewAdjustment = l.viewAdjustment + :amount where l.id = :id and l.viewAdjustment <= :maxBefore")
    int addViewAdjustment(@Param("id") Long id, @Param("amount") long amount, @Param("maxBefore") long maxBefore);

}
