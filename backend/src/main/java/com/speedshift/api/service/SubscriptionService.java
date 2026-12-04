package com.speedshift.api.service;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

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
            "Annonces illimitées et mises en avant",
            "Badge Premium sur le profil et les annonces",
            "Statistiques des annonces",
            "Rappel avant la fin de l’abonnement"
        );
    }

    @Transactional
    public void remindExpiringSubscriptions() {
        Instant now = Instant.now();
        for (Long userId : userRepository.findSubscriptionReminderCandidates(now, now.plus(3, ChronoUnit.DAYS))) {
            User user = userRepository.findByIdForUpdate(userId).orElse(null);
            if (user == null) continue;
            Instant checkedAt = Instant.now();
            if (needsReminder(user.getPremiumUntil(), user.getPremiumReminderFor(), checkedAt)) {
                notificationService.notifySubscriptionExpiring(user, "Premium");
                user.setPremiumReminderFor(user.getPremiumUntil());
            }
            if (needsReminder(user.getProUntil(), user.getProReminderFor(), checkedAt)) {
                notificationService.notifySubscriptionExpiring(user, "Pro");
                user.setProReminderFor(user.getProUntil());
            }
        }
    }

    private boolean needsReminder(Instant expiry, Instant remindedFor, Instant now) {
        return expiry != null && expiry.isAfter(now) && !expiry.isAfter(now.plus(3, ChronoUnit.DAYS))
            && !Objects.equals(expiry, remindedFor);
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
