package com.speedshift.api.service;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;

@Service
public class SubscriptionService {

    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public SubscriptionService(UserRepository userRepository, NotificationService notificationService) {
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public SubscriptionDtos.SubscriptionInfoResponse getSubscriptionInfo(User user) {
        boolean isPremium = user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(Instant.now());
        return new SubscriptionDtos.SubscriptionInfoResponse(
            isPremium,
            user.getPremiumUntil(),
            99.00,
            "Afficher les annonces en premier",
            "Augmenter la visibilité des annonces",
            "Accès aux statistiques détaillées",
            "Support prioritaire"
        );
    }

    @Transactional
    public void checkAndExpireSubscriptions() {
        userRepository.findAll().stream()
            .filter(user -> user.getPremiumUntil() != null && user.getPremiumUntil().isBefore(Instant.now()))
            .forEach(user -> {
                user.setPremiumUntil(null);
                user.setUpdatedAt(LocalDateTime.now());
                userRepository.save(user);
                notificationService.notifySubscriptionExpired(user);
            });
    }
}
