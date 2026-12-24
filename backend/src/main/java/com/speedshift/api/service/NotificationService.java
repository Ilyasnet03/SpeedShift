package com.speedshift.api.service;

import com.speedshift.api.dto.NotificationDtos;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Notification;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.NotificationRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Transactional
    public Notification notifyListingExpired(Listing listing, User seller) {
        return createNotification(
            seller.getId(),
            NotificationType.LISTING_EXPIRED,
            "Annonce Expirée",
            "Votre annonce \"" + listing.getTitle() + "\" a expiré. Vous pouvez la renouveler.",
            listing.getId(),
            null,
            "/my-listings"
        );
    }

    @Transactional
    public Notification notifyListingRenewed(Listing listing, User seller) {
        return createNotification(
            seller.getId(),
            NotificationType.LISTING_RENEWED,
            "Annonce Renouvelée",
            "Votre annonce \"" + listing.getTitle() + "\" a été renouvelée pour 90 jours.",
            listing.getId(),
            null,
            "/listing/" + listing.getId()
        );
    }

    @Transactional
    public Notification notifySubscriptionExpired(User user) {
        return createNotification(
            user.getId(),
            NotificationType.SUBSCRIPTION_EXPIRED,
            "Abonnement Expiré",
            "Votre abonnement Premium a expiré. Réabonnez-vous pour continuer à bénéficier de la visibilité premium.",
            null,
            null,
            "/subscription"
        );
    }

    @Transactional
    public Notification notifySubscriptionExpiring(User user, String plan) {
        return createNotification(
            user.getId(),
            NotificationType.SUBSCRIPTION_EXPIRING,
            "Abonnement " + plan + " bientôt expiré",
            "Votre abonnement " + plan + " expire dans moins de 3 jours. Contactez-nous pour le renouveler.",
            null,
            null,
            "/subscription"
        );
    }

    @Transactional
    public Notification notifySubscriptionPromotion(User user) {
        return createNotification(
            user.getId(),
            NotificationType.SUBSCRIPTION_PROMOTION,
            "Offre Spéciale Premium",
            "Passez Premium à 99 DH/mois (ou 990 DH/an, 2 mois offerts) pour publier jusqu'à 6 annonces, dont 2 boostées en tête des résultats, et atteindre plus d'acheteurs.",
            null,
            null,
            "/subscription"
        );
    }

    @Transactional
    public Notification notifySystemAnnouncement(List<Long> userIds, String title, String message) {
        userIds.forEach(userId -> createNotification(
            userId,
            NotificationType.SYSTEM_ANNOUNCEMENT,
            title,
            message,
            null,
            null,
            null
        ));
        return null;
    }

    /** Rappel « brouillon à terminer », envoyé une fois après 24 h sans modification. */
    @Transactional
    public Notification notifyDraftReminder(Listing draft, java.time.LocalDateTime deletionAt) {
        String title = draft.getTitle() == null || draft.getTitle().isBlank() ? "sans titre" : "« " + draft.getTitle().trim() + " »";
        String when = deletionAt.format(java.time.format.DateTimeFormatter.ofPattern("EEEE d MMMM", java.util.Locale.FRENCH));
        return createNotification(
            draft.getSellerId(),
            NotificationType.DRAFT_REMINDER,
            "Votre annonce attend d'être publiée",
            "Votre brouillon " + title + " n'est pas encore en ligne. Terminez-le avant " + when
                + ", sinon il sera supprimé automatiquement.",
            draft.getId(),
            null,
            "/sell?draft=" + draft.getId()
        );
    }

    /** Retire les rappels d'un brouillon publié ou supprimé (leur lien ne mènerait plus nulle part). */
    @Transactional
    public void clearDraftReminders(List<Long> listingIds) {
        if (listingIds.isEmpty()) return;
        notificationRepository.deleteByListingIdsAndType(listingIds, NotificationType.DRAFT_REMINDER);
    }

    @Transactional
    public Notification createNotification(Long userId, NotificationType type, String title, String message,
                                           Long relatedListingId, Long relatedUserId, String link) {
        Notification notification = Notification.builder()
            .userId(userId)
            .type(type)
            .title(title)
            .message(message)
            .relatedListingId(relatedListingId)
            .relatedUserId(relatedUserId)
            .link(link)
            .read(false)
            .createdAt(LocalDateTime.now())
            .build();
        return notificationRepository.save(notification);
    }

    public List<NotificationDtos.NotificationResponse> getNotifications(Long userId, int limit) {
        return notificationRepository.findRecentByUserId(userId, limit).stream()
            .map(this::toResponse)
            .toList();
    }

    public List<NotificationDtos.NotificationResponse> getUnreadNotifications(Long userId) {
        return notificationRepository.findUnreadByUserId(userId).stream()
            .map(this::toResponse)
            .toList();
    }

    public long getUnreadCount(Long userId) {
        return notificationRepository.countUnreadByUserId(userId);
    }

    @Transactional
    public void markAsRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable."));
        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(LocalDateTime.now());
            notificationRepository.save(notification);
        }
    }

    @Transactional
    public void delete(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notification introuvable."));
        notificationRepository.delete(notification);
    }

    @Transactional
    public void markAllAsRead(Long userId) {
        notificationRepository.findUnreadByUserId(userId).forEach(notification -> {
            notification.setRead(true);
            notification.setReadAt(LocalDateTime.now());
            notificationRepository.save(notification);
        });
    }

    private NotificationDtos.NotificationResponse toResponse(Notification notification) {
        return new NotificationDtos.NotificationResponse(
            notification.getId(),
            notification.getType().name(),
            notification.getTitle(),
            notification.getMessage(),
            notification.getRelatedListingId(),
            notification.getLink(),
            notification.isRead(),
            notification.getCreatedAt(),
            notification.getReadAt()
        );
    }
}
