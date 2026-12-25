package com.speedshift.api.repository;

import com.speedshift.api.entity.SavedSearch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SavedSearchRepository extends JpaRepository<SavedSearch, Long> {

    List<SavedSearch> findByUserIdOrderByCreatedAtDesc(Long userId);

    Optional<SavedSearch> findByIdAndUserId(Long id, Long userId);

    long countByUserId(Long userId);

    /** Alertes susceptibles de correspondre à une annonce de cette catégorie (le reste est vérifié en Java). */
    @Query("select s from SavedSearch s where (s.category is null or lower(s.category) = lower(:category)) and s.userId <> :sellerId")
    List<SavedSearch> findCandidates(@Param("category") String category, @Param("sellerId") Long sellerId);

    @Modifying
    @Query("delete from SavedSearch s where s.userId = :userId")
    int deleteByUserId(@Param("userId") Long userId);
}
