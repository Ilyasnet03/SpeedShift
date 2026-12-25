package com.speedshift.api.service;

import com.speedshift.api.dto.AdminDtos.DashboardStats;
import com.speedshift.api.dto.AdminDtos.ListingSummary;
import com.speedshift.api.dto.AdminDtos.UserSummary;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.Role;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final ListingRepository listingRepository;
    private final NotificationService notificationService;

    private final SubscriptionBoostService boosts;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AccountDeletionService accountDeletion;

    public AdminService(UserRepository userRepository, ListingRepository listingRepository, NotificationService notificationService,
                        SubscriptionBoostService boosts) {
        this.boosts = boosts;
        this.userRepository = userRepository;
        this.listingRepository = listingRepository;
        this.notificationService = notificationService;
    }

    public DashboardStats getDashboardStats() {
        List<User> users = userRepository.findAll();
        List<Listing> listings = listingRepository.findAllExceptDrafts();
        LocalDateTime thirtyDaysAgo = LocalDateTime.now().minusDays(30);
        List<Listing> published = listings.stream()
            .filter(listing -> hasStatus(listing, "PUBLISHED"))
            .toList();
        BigDecimal averagePrice = published.stream()
            .map(Listing::getPrice)
            .filter(price -> price != null)
            .reduce(BigDecimal.ZERO, BigDecimal::add)
            .divide(BigDecimal.valueOf(Math.max(
                published.stream().filter(listing -> listing.getPrice() != null).count(), 1
            )), 2, RoundingMode.HALF_UP);

        return new DashboardStats(
            users.size(),
            users.stream().filter(User::isEnabled).count(),
            users.stream().filter(user -> !user.isEnabled()).count(),
            users.stream().filter(user -> user.getCreatedAt() != null && user.getCreatedAt().isAfter(thirtyDaysAgo)).count(),
            listings.size(),
            published.size(),
            listings.stream().filter(listing -> hasStatus(listing, "PENDING")).count(),
            listings.stream().filter(listing -> hasStatus(listing, "REJECTED")).count(),
            averagePrice
        );
    }

    public List<UserSummary> getUsers() {
        return userRepository.findAll().stream()
            .sorted(Comparator.comparing(User::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
            .map(this::toUserSummary)
            .toList();
    }

    @Transactional
    public UserSummary setPremiumUntil(Long id, Instant premiumUntil) {
        if (premiumUntil != null && !premiumUntil.isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date d'expiration doit être dans le futur.");
        }
        User user = userRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
        Instant previous = user.getPremiumUntil();
        user.setPremiumUntil(premiumUntil);
        user.setUpdatedAt(LocalDateTime.now());
        User saved = userRepository.save(user);
        if (premiumUntil != null && !premiumUntil.equals(previous)) {
            notificationService.createNotification(user.getId(),
                com.speedshift.api.entity.Notification.NotificationType.SUBSCRIPTION_PROMOTION,
                "Abonnement Premium activé",
                "Votre abonnement Premium est actif : jusqu'à " + SubscriptionPlans.PREMIUM_LISTING_LIMIT + " annonces, dont "
                    + SubscriptionPlans.PREMIUM_BOOST_SLOTS + " boostées au choix. Choisissez-les dans « Mes annonces ».",
                null, null, "/my-listings");
        }
        boosts.trimToPlan(saved.getId());
        return toUserSummary(saved);
    }

    @Transactional
    public UserSummary setProUntil(Long id, Instant proUntil) {
        return setProUntil(id, proUntil, null);
    }

    @Transactional
    public UserSummary setProUntil(Long id, Instant proUntil, User.SubscriptionPlan plan) {
        if (proUntil != null && !proUntil.isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date d'expiration doit être dans le futur.");
        }
        User user = userRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
        Instant previous = user.getProUntil();
        User.SubscriptionPlan previousPlan = user.getProPlan();
        if (plan != null) user.setProPlan(plan);
        user.setProUntil(proUntil);
        user.setUpdatedAt(LocalDateTime.now());
        User saved = userRepository.save(user);
        if (proUntil != null && (!proUntil.equals(previous) || user.getProPlan() != previousPlan)) {
            boolean plus = user.getProPlan() == User.SubscriptionPlan.PRO_PLUS;
            String label = plus ? "Pro+" : "Pro";
            String quota = plus ? "annonces illimitées et toutes boostées" : "jusqu'à " + SubscriptionPlans.PRO_LISTING_LIMIT
                + " annonces actives dont " + SubscriptionPlans.PRO_BOOST_SLOTS + " boostées au choix";
            notificationService.createNotification(user.getId(),
                com.speedshift.api.entity.Notification.NotificationType.SUBSCRIPTION_PROMOTION,
                "Abonnement " + label + " activé",
                "Votre offre " + label + " est active : " + quota + ", remontée quotidienne et boutique. Configurez votre boutique.",
                null, null, "/ma-boutique");
        }
        boosts.trimToPlan(saved.getId());
        return toUserSummary(saved);
    }

    @Transactional
    public UserSummary setCertification(Long id, boolean certified) {
        User user = userRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
        user.setSpeedshiftCertified(certified);
        user.setUpdatedAt(LocalDateTime.now());
        return toUserSummary(userRepository.save(user));
    }

    @Transactional
    public UserSummary setUserEnabled(Long id, boolean enabled, User actor) {
        User user = userRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("User not found: " + id));
        if (!enabled && actor.getId().equals(user.getId())) {
            throw new IllegalArgumentException("An administrator cannot disable their own account");
        }
        if (!enabled && isLastEnabledAdmin(user)) {
            throw new IllegalArgumentException("The last active administrator cannot be disabled");
        }
        user.setEnabled(enabled);
        user.setUpdatedAt(LocalDateTime.now());
        return toUserSummary(userRepository.save(user));
    }

    @Transactional
    public UserSummary setUserRole(Long id, Role role, User actor) {
        User user = userRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("User not found: " + id));
        if (user.getRole() == Role.AGENCY && role != Role.AGENCY) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le rôle d'un compte agence ne peut pas être modifié.");
        }
        if (actor.getId().equals(user.getId()) && role != Role.ADMIN) {
            throw new IllegalArgumentException("An administrator cannot remove their own administrator role");
        }
        if (role != Role.ADMIN && isLastEnabledAdmin(user)) {
            throw new IllegalArgumentException("The last active administrator cannot be demoted");
        }
        user.setRole(role);
        user.setUpdatedAt(LocalDateTime.now());
        return toUserSummary(userRepository.save(user));
    }

    @Transactional
    public void deleteUser(Long id, User actor) {
        User user = userRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
        if (actor.getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas supprimer votre propre compte administrateur.");
        }
        if (isLastEnabledAdmin(user)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le dernier administrateur actif ne peut pas être supprimé.");
        }
        // Supprime aussi ses annonces, favoris et alertes (sinon ses annonces resteraient en ligne sans vendeur).
        if (accountDeletion != null) accountDeletion.erase(user);
        else userRepository.delete(user);
    }

    public List<ListingSummary> getListings() {
        return listingRepository.findAllExceptDrafts().stream()
            .sorted(Comparator.comparing(Listing::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
            .map(this::toListingSummary)
            .toList();
    }

    @Transactional
    public void deleteListing(Long id) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        listingRepository.delete(listing);
    }

    @Transactional
    public ListingSummary setListingStatus(Long id, String status) {
        Listing listing = listingRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Listing not found: " + id));
        listing.setStatus(status.toLowerCase(Locale.ROOT));
        // Décision de modération : le vendeur ne peut plus restaurer lui-même l'annonce.
        listing.setArchivedFrom(null);
        listing.setUpdatedAt(LocalDateTime.now());
        return toListingSummary(listingRepository.save(listing));
    }

    private boolean isLastEnabledAdmin(User user) {
        return user.getRole() == Role.ADMIN
            && user.isEnabled()
            && userRepository.countByRoleAndEnabled(Role.ADMIN, true) <= 1;
    }

    private boolean hasStatus(Listing listing, String status) {
        return listing.getStatus() != null && listing.getStatus().equalsIgnoreCase(status);
    }

    private UserSummary toUserSummary(User user) {
        return new UserSummary(
            user.getId(), user.getFirstName(), user.getLastName(), user.getEmail(),
            user.getPhone(), user.getRole().name(), user.isEnabled(), user.getCreatedAt(),
            user.getPremiumUntil(), user.isSpeedshiftCertified(), user.getProUntil(),
            user.getProPlan() == null ? User.SubscriptionPlan.PRO.name() : user.getProPlan().name()
        );
    }

    private ListingSummary toListingSummary(Listing listing) {
        return new ListingSummary(
            listing.getId(), listing.getTitle(), listing.getCategory(), listing.getBrand(),
            listing.getModel(), listing.getCity(), listing.getPrice(), listing.getSellerName(),
            listing.getSellerPhone(), listing.getStatus(), listing.getImageUrl(),
            listing.getDescription(), listing.getCreatedAt()
        );
    }
}
