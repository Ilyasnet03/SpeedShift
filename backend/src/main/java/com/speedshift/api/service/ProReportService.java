package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingEventRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Rapport mensuel des comptes Pro : vues et contacts reçus sur le mois. */
@Service
public class ProReportService {

    public record MonthReport(String month, String label, long views, long whatsapp, long calls, long messages, long contacts) {}

    public record ProReport(MonthReport current, MonthReport previous) {}

    private final UserRepository users;
    private final ListingRepository listings;
    private final ListingEventRepository events;
    private final ConversationRepository conversations;
    private final NotificationService notifications;

    public ProReportService(UserRepository users, ListingRepository listings, ListingEventRepository events,
                            ConversationRepository conversations, NotificationService notifications) {
        this.users = users;
        this.listings = listings;
        this.events = events;
        this.conversations = conversations;
        this.notifications = notifications;
    }

    public ProReport reportFor(User principal) {
        User user = users.findById(principal.getId()).orElse(principal);
        if (user.getProUntil() == null || !user.getProUntil().isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Le rapport mensuel est réservé aux comptes Pro.");
        }
        YearMonth now = YearMonth.now();
        return new ProReport(month(user, now), month(user, now.minusMonths(1)));
    }

    MonthReport month(User seller, YearMonth month) {
        LocalDateTime from = month.atDay(1).atStartOfDay();
        LocalDateTime to = month.plusMonths(1).atDay(1).atStartOfDay();
        List<Long> ids = listings.findBySellerIdOrderByCreatedAtDesc(seller.getId()).stream().map(Listing::getId).toList();
        Map<String, Long> byType = new HashMap<>();
        if (!ids.isEmpty()) {
            for (Object[] row : events.countByTypeBetween(ids, from, to)) byType.put((String) row[0], (Long) row[1]);
        }
        // Même mode de calcul des vues que les statistiques du tableau de bord vendeur.
        long views = byType.getOrDefault("VIEW", 0L) * ListingEventService.viewMultiplier(seller, Instant.now());
        long whatsapp = byType.getOrDefault("WHATSAPP", 0L);
        long calls = byType.getOrDefault("CALL", 0L);
        long messages = conversations.countBySellerIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(seller.getId(), from, to);
        String label = month.getMonth().getDisplayName(TextStyle.FULL, Locale.FRENCH) + " " + month.getYear();
        return new MonthReport(month.toString(), label, views, whatsapp, calls, messages, whatsapp + calls + messages);
    }

    /**
     * Envoie le rapport du mois écoulé à chaque compte Pro actif qui ne l'a pas encore reçu.
     * Appelé chaque jour : un serveur arrêté le 1er du mois rattrape l'envoi au démarrage suivant.
     */
    @Transactional
    public int sendMonthlyReports() {
        YearMonth previous = YearMonth.now().minusMonths(1);
        String key = previous.toString();
        Instant now = Instant.now();
        int sent = 0;
        for (User user : users.findAll()) {
            if (user.getProUntil() == null || !user.getProUntil().isAfter(now) || key.equals(user.getProReportMonth())) continue;
            MonthReport report = month(user, previous);
            String text = "En " + report.label() + ", vos annonces ont eu " + report.views() + " vues et "
                + report.contacts() + " contacts (" + report.whatsapp() + " WhatsApp, " + report.calls() + " appels, "
                + report.messages() + " conversations).";
            notifications.createNotification(user.getId(), NotificationType.SYSTEM_ANNOUNCEMENT,
                "Votre rapport de " + report.label(), text, null, null, "/ma-boutique");
            user.setProReportMonth(key);
            users.save(user);
            sent++;
        }
        return sent;
    }
}
