package com.speedshift.api.repository;

import com.speedshift.api.entity.DealerStore;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface DealerStoreRepository extends JpaRepository<DealerStore, Long> {
    Optional<DealerStore> findByOwnerId(Long ownerId);
    Optional<DealerStore> findBySlug(String slug);
    boolean existsBySlugAndIdNot(String slug, Long id);
    boolean existsBySlug(String slug);
    java.util.List<DealerStore> findBySlugIsNull();
}
