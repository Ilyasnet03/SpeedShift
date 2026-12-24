package com.speedshift.api.service;

import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

@Service
public class ReferralService {
    public static final long REWARD_DAYS = 7;
    /**
     * Récompenses au plus par parrain : au-delà, ses filleuls gardent leur bonus mais lui n'en reçoit plus.
     * Empêche de cumuler du Premium sans fin avec des comptes créés sur des adresses jetables.
     */
    public static final int MAX_REWARDED_REFERRALS = 10;
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final NotificationService notifications;

    public ReferralService(UserRepository users, NotificationService notifications) {
        this.users = users;
        this.notifications = notifications;
    }

    public record ReferralInfo(String code, long invited, long rewarded, long rewardDays) {}

    @Transactional
    public ReferralInfo info(User user) {
        User current = users.findById(user.getId()).orElse(user);
        if (current.getReferralCode() == null) {
            String code;
            do {
                StringBuilder builder = new StringBuilder("SS");
                for (int i = 0; i < 6; i++) builder.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
                code = builder.toString();
            } while (users.findByReferralCode(code).isPresent());
            current.setReferralCode(code);
            users.save(current);
        }
        return new ReferralInfo(current.getReferralCode(), users.countByReferredById(current.getId()),
            users.countByReferredByIdAndReferralRewardedTrue(current.getId()), REWARD_DAYS);
    }

    @Transactional
    public void onListingPublished(User seller) {
        // Verrou sur le filleul : deux annonces publiées en même temps ne déclenchent qu'une seule récompense.
        User referred = users.findByIdForUpdate(seller.getId()).orElse(null);
        if (referred == null || referred.getReferredById() == null || referred.isReferralRewarded()) return;
        // Verrou sur le parrain : son compteur de récompenses est lu et respecté une seule fois à la fois.
        User referrer = users.findByIdForUpdate(referred.getReferredById()).orElse(null);
        boolean referrerEligible = referrer != null
            && users.countByReferredByIdAndReferralRewardedTrue(referrer.getId()) < MAX_REWARDED_REFERRALS;
        referred.setReferralRewarded(true);
        grant(referred, "Bienvenue chez SpeedShift ! Votre première annonce vous offre " + REWARD_DAYS + " jours de Premium (parrainage).");
        if (referrerEligible) {
            grant(referrer, referred.getFirstName() + " a publié sa première annonce : " + REWARD_DAYS + " jours de Premium offerts grâce à votre parrainage !");
        }
    }

    private void grant(User user, String message) {
        Instant now = Instant.now();
        Instant base = user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(now) ? user.getPremiumUntil() : now;
        user.setPremiumUntil(base.plus(REWARD_DAYS, ChronoUnit.DAYS));
        user.setUpdatedAt(LocalDateTime.now());
        users.save(user);
        notifications.createNotification(user.getId(), NotificationType.SUBSCRIPTION_PROMOTION,
            "Boost Premium offert", message, null, null, "/subscription");
    }
}
