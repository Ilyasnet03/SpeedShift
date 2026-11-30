package com.speedshift.api.service;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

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
    public SubscriptionDtos.SubscriptionResponse subscribePremium(User user, SubscriptionDtos.SubscribeRequest request) {
        if (request.monthCount() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nombre de mois doit être positif.");
        }

        Instant newExpiration;
        if (user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(Instant.now())) {
            newExpiration = user.getPremiumUntil().plusSeconds(2592000L * request.monthCount()); // 30 days in seconds
        } else {
            newExpiration = Instant.now().plusSeconds(2592000L * request.monthCount());
        }

        user.setPremiumUntil(newExpiration);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);

        notificationService.createNotification(
            user.getId(),
            com.speedshift.api.entity.Notification.NotificationType.SUBSCRIPTION_PROMOTION,
            "Abonnement Premium Activé",
            "Vous bénéficiez maintenant de la visibilité premium pour " + request.monthCount() + " mois !",
            null,
            null,
            null
        );

        return new SubscriptionDtos.SubscriptionResponse(
            true,
            newExpiration,
            "Abonnement premium activé avec succès."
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
