package com.speedshift.api.service;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;

@Service
public class SubscriptionService {

    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final ListingRepository listingRepository;

    public SubscriptionService(UserRepository userRepository, NotificationService notificationService,
                               ListingRepository listingRepository) {
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.listingRepository = listingRepository;
    }

    public SubscriptionDtos.SubscriptionInfoResponse getSubscriptionInfo(User principal) {
        User user = userRepository.findById(principal.getId()).orElse(principal);
        Instant now = Instant.now();
        boolean isPremium = user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(now);
        User.SubscriptionPlan plan = user.activeSubscription(now);
        Instant planUntil = plan == null ? null : plan == User.SubscriptionPlan.PREMIUM ? user.getPremiumUntil() : user.getProUntil();
        return new SubscriptionDtos.SubscriptionInfoResponse(
            isPremium,
            user.getPremiumUntil(),
            SubscriptionPlans.monthlyPrice(User.SubscriptionPlan.PREMIUM),
            plan == null ? "FREE" : plan.name(),
            planUntil,
            SubscriptionPlans.listingLimit(user, now),
            listingRepository.countActiveBySeller(user.getId()),
            List.of(
                "Jusqu’à " + SubscriptionPlans.PREMIUM_LISTING_LIMIT + " annonces actives",
                SubscriptionPlans.PREMIUM_BOOST_SLOTS + " annonces boostées au choix",
                "Badge Premium sur le profil et les annonces",
                "Statistiques des annonces"
            )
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
                notificationService.notifySubscriptionExpiring(user, SubscriptionPlans.label(
                    user.getProPlan() == User.SubscriptionPlan.PRO_PLUS ? User.SubscriptionPlan.PRO_PLUS : User.SubscriptionPlan.PRO));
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
