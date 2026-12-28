package com.speedshift.api.repository;

import com.speedshift.api.entity.PushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {

    Optional<PushSubscription> findByEndpoint(String endpoint);

    List<PushSubscription> findByUserIdOrderByUpdatedAtDesc(Long userId);

    @Transactional
    void deleteByEndpoint(String endpoint);

    @Transactional
    void deleteByEndpointAndUserId(String endpoint, Long userId);

    @Transactional
    void deleteByUserId(Long userId);
}
