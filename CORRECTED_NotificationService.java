package com.speedshift.api.service;

import com.speedshift.api.dto.NotificationDtos;
import com.speedshift.api.entity.Notification;
import com.speedshift.api.entity.NotificationType;
import com.speedshift.api.repository.NotificationRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public void notifyListingExpired(Long userId, Long listingId, String listingTitle) {
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setType(NotificationType.LISTING_EXPIRED);
        notification.setTitle("Annonce expirée");
        notification.setMessage("Votre annonce \"" + listingTitle + "\" a expiré");
        notification.setLink("/my-listings/" + listingId);
        notification.setRead(false);
        notification.setCreatedAt(Instant.now());
        notificationRepository.save(notification);
    }

    public void notifyListingRenewed(Long userId, Long listingId, String listingTitle) {
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setType(NotificationType.LISTING_RENEWED);
        notification.setTitle("Annonce renouvelée");
        notification.setMessage("Votre annonce \"" + listingTitle + "\" a été renouvelée pour 90 jours");
        notification.setLink("/my-listings/" + listingId);
        notification.setRead(false);
        notification.setCreatedAt(Instant.now());
        notificationRepository.save(notification);
    }

    public void notifySubscriptionActivated(Long userId, int monthCount) {
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setType(NotificationType.SUBSCRIPTION_ACTIVATED);
        notification.setTitle("Abonnement Premium activé");
        notification.setMessage("Votre abonnement premium (" + monthCount + " mois) a été activé");
        notification.setLink("/account/subscription");
        notification.setRead(false);
        notification.setCreatedAt(Instant.now());
        notificationRepository.save(notification);
    }

    public void notifySubscriptionExpiring(Long userId) {
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setType(NotificationType.SUBSCRIPTION_EXPIRING);
        notification.setTitle("Abonnement expiring bientôt");
        notification.setMessage("Votre abonnement premium expire bientôt. Renouvelez pour continuer à bénéficier des avantages");
        notification.setLink("/account/subscription");
        notification.setRead(false);
        notification.setCreatedAt(Instant.now());
        notificationRepository.save(notification);
    }

    // ✅ FAILLE #2 FIXÉE: Ajout de userId pour vérifier la propriété
    @Transactional
    public void markAsRead(Long notificationId, Long userId) {
        notificationRepository.findById(notificationId).ifPresentOrElse(
            notification -> {
                // Vérifier que la notification appartient à l'utilisateur
                if (!notification.getUserId().equals(userId)) {
                    throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Vous ne pouvez pas accéder à cette notification"
                    );
                }
                notification.setRead(true);
                notification.setReadAt(Instant.now());
                notificationRepository.save(notification);
            },
            () -> {
                throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Notification non trouvée"
                );
            }
        );
    }

    @Transactional
    public void markAllAsRead(Long userId) {
        // userId vient de @AuthenticationPrincipal, donc sûr
        notificationRepository.findUnreadByUserId(userId).forEach(notification -> {
            notification.setRead(true);
            notification.setReadAt(Instant.now());
            notificationRepository.save(notification);
        });
    }

    @Transactional
    public void deleteNotification(Long notificationId, Long userId) {
        notificationRepository.findById(notificationId).ifPresentOrElse(
            notification -> {
                // Vérifier la propriété
                if (!notification.getUserId().equals(userId)) {
                    throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Vous ne pouvez pas supprimer cette notification"
                    );
                }
                notificationRepository.delete(notification);
            },
            () -> {
                throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Notification non trouvée"
                );
            }
        );
    }

    public List<NotificationDtos.NotificationResponse> getNotifications(Long userId, int limit) {
        return notificationRepository.findRecentByUserId(userId, Math.min(limit, 500))
            .stream()
            .map(this::mapToDto)
            .collect(Collectors.toList());
    }

    public List<NotificationDtos.NotificationResponse> getUnreadNotifications(Long userId) {
        return notificationRepository.findUnreadByUserId(userId)
            .stream()
            .map(this::mapToDto)
            .collect(Collectors.toList());
    }

    public long getUnreadCount(Long userId) {
        return notificationRepository.countUnreadByUserId(userId);
    }

    private NotificationDtos.NotificationResponse mapToDto(Notification notification) {
        return new NotificationDtos.NotificationResponse(
            notification.getId(),
            notification.getType().toString(),
            notification.getTitle(),
            notification.getMessage(),
            notification.getLink(),
            notification.isRead(),
            notification.getCreatedAt(),
            notification.getReadAt()
        );
    }
}
