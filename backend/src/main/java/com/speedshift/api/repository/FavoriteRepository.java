package com.speedshift.api.repository;

import com.speedshift.api.entity.Favorite;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface FavoriteRepository extends JpaRepository<Favorite, Long> {

    @Query("select f.listingId from Favorite f where f.userId = :userId order by f.createdAt asc, f.id asc")
    List<Long> findListingIdsByUserId(@Param("userId") Long userId);

    @Query("select f.userId from Favorite f where f.listingId = :listingId")
    List<Long> findUserIdsByListingId(@Param("listingId") Long listingId);

    boolean existsByUserIdAndListingId(Long userId, Long listingId);

    long countByUserId(Long userId);

    @Modifying
    @Query("delete from Favorite f where f.userId = :userId and f.listingId = :listingId")
    int deleteByUserIdAndListingId(@Param("userId") Long userId, @Param("listingId") Long listingId);

    @Modifying
    @Query("delete from Favorite f where f.userId = :userId")
    int deleteByUserId(@Param("userId") Long userId);

    @Modifying
    @Query("delete from Favorite f where f.listingId in :listingIds")
    int deleteByListingIdIn(@Param("listingIds") List<Long> listingIds);
}
