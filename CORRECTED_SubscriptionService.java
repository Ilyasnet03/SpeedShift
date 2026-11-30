package com.speedshift.api.service;

import com.speedshift.api.dto.SubscriptionDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Map;

@Service
@Transactional
public class SubscriptionService {

    private static final Logger logger = LoggerFactory.getLogger(SubscriptionService.class);
    private static final int BASE_PRICE = 99;  // DH

    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public SubscriptionService(UserRepository userRepository, NotificationService notificationService) {
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    // ✅ FAILLE #4 FIXÉE: Limite 36 mois + validation stricte
    @Transactional
    public SubscriptionDtos.SubscriptionResponse subscribePremium(
            User user,
            SubscriptionDtos.SubscribeRequest request
    ) {
        // Validation stricte: entre 1 et 36 mois
        if (request.monthCount() <= 0 || request.monthCount() > 36) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Le nombre de mois doit être entre 1 et 36"
            );
        }

        // Barème de remises serveur (non modifiable côté client)
        Map<Integer, Double> discounts = Map.of(
            1, 1.0,
            3, 0.9,
            6, 0.83,
            12, 0.73
        );

        // Recalculer le prix selon le barème serveur
        double discount = discounts.getOrDefault(request.monthCount(), 1.0);
        int totalPrice = (int) (BASE_PRICE * request.monthCount() * discount);

        // Log d'audit: tracer l'achat
        logger.info("User {} attempting subscription for {} months, calculated price: {} DH",
            user.getId(), request.monthCount(), totalPrice);

        // Calculer la nouvelle date d'expiration
        Instant newExpiration;
        if (user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(Instant.now())) {
            // Prolonger l'abonnement existant
            newExpiration = user.getPremiumUntil().plusSeconds(2592000L * request.monthCount());
        } else {
            // Nouveau abonnement
            newExpiration = Instant.now().plusSeconds(2592000L * request.monthCount());
        }

        // Mettre à jour l'utilisateur
        user.setPremiumUntil(newExpiration);
        userRepository.save(user);

        // Créer une notification
        notificationService.notifySubscriptionActivated(user.getId(), request.monthCount());

        logger.info("User {} subscription activated until {}", user.getId(), newExpiration);

        return new SubscriptionDtos.SubscriptionResponse(
            true,
            "Abonnement Premium activé jusqu'au " + newExpiration,
            newExpiration,
            totalPrice
        );
    }

    public SubscriptionDtos.SubscriptionInfoResponse getSubscriptionInfo(User user) {
        boolean isPremium = user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(Instant.now());
        return new SubscriptionDtos.SubscriptionInfoResponse(
            isPremium,
            user.getPremiumUntil()
        );
    }

    public boolean isPremiumUser(User user) {
        return user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(Instant.now());
    }

    public long getDaysUntilExpiration(User user) {
        if (!isPremiumUser(user)) {
            return 0;
        }
        return (user.getPremiumUntil().toEpochMilli() - System.currentTimeMillis()) / (1000 * 60 * 60 * 24);
    }

    // Vérifier et notifier les abonnements qui expirent bientôt (< 7 jours)
    @Transactional
    public void notifyExpiringSubscriptions() {
        // Cette méthode peut être appelée via une tâche planifiée
        // Elle va notifier tous les utilisateurs dont l'abonnement expire dans 7 jours
        logger.info("Checking for expiring subscriptions...");
        // TODO: Implémenter la logique de notification
    }
}
