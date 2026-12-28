package com.speedshift.api.repository;

import com.speedshift.api.entity.Conversation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ConversationRepository extends JpaRepository<Conversation, Long> {
    Optional<Conversation> findByListingIdAndBuyerId(Long listingId, Long buyerId);

    /** Verrouille la conversation : deux offres ou réponses simultanées sont traitées l'une après l'autre. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select c from Conversation c where c.id = :id")
    Optional<Conversation> findLockedById(@org.springframework.data.repository.query.Param("id") Long id);

    boolean existsByBuyerIdAndSellerId(Long buyerId, Long sellerId);

    List<Conversation> findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(Long buyerId, Long sellerId);

    long countBySellerIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(Long sellerId, java.time.LocalDateTime from, java.time.LocalDateTime to);
}
