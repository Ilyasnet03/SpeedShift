package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.NotificationRepository;
import com.speedshift.api.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * Suppression définitive d'un compte (exigence Google Play / loi 09-08) :
 * annonces, conversations, avis, favoris, alertes, notifications, boutique et agence.
 */
@Service
public class AccountDeletionService {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    private final UserRepository users;
    private final ListingRepository listings;
    private final NotificationRepository notifications;
    private final AlertService alerts;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final com.speedshift.api.repository.PushSubscriptionRepository pushSubscriptions;

    public AccountDeletionService(UserRepository users, ListingRepository listings, NotificationRepository notifications,
                                  AlertService alerts, PasswordEncoder passwordEncoder, EmailService emailService,
                                  com.speedshift.api.repository.PushSubscriptionRepository pushSubscriptions) {
        this.pushSubscriptions = pushSubscriptions;
        this.users = users;
        this.listings = listings;
        this.notifications = notifications;
        this.alerts = alerts;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
    }

    /** L'utilisateur supprime lui-même son compte, après avoir confirmé son mot de passe. */
    @Transactional
    public void deleteOwnAccount(User principal, String password) {
        User user = users.findById(principal.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte introuvable."));
        if (password == null || !passwordEncoder.matches(password, user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mot de passe incorrect.");
        }
        if (user.getRole() == User.Role.ADMIN && user.isEnabled() && users.countByRoleAndEnabled(User.Role.ADMIN, true) <= 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le dernier administrateur actif ne peut pas supprimer son compte.");
        }
        String email = user.getEmail();
        String firstName = user.getFirstName();
        erase(user);
        log.info("Compte {} supprimé à la demande de son titulaire", user.getId());
        afterCommit(() -> emailService.sendAccountDeleted(email, firstName));
    }

    /** Efface le compte et tout ce qui lui appartient. Utilisé aussi par l'administration. */
    @Transactional
    public void erase(User user) {
        List<Listing> own = listings.findBySellerIdOrderByCreatedAtDesc(user.getId());
        List<Long> ownIds = own.stream().map(Listing::getId).toList();
        alerts.forgetUser(user.getId(), ownIds);
        notifications.deleteByUserId(user.getId());
        pushSubscriptions.deleteByUserId(user.getId());
        // Les annonces ne doivent pas rester en ligne avec le nom et le téléphone du vendeur.
        // Leurs vues, signalements, statistiques et conversations sont supprimés avec elles (ON DELETE CASCADE).
        listings.deleteAll(own);
        users.delete(user);
    }

    private static void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }
}
