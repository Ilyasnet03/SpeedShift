package com.speedshift.api.service;

import com.speedshift.api.dto.RentalDtos.*;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.RentalAgency;
import com.speedshift.api.entity.RentalEvent;
import com.speedshift.api.entity.RentalVehicle;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.AgencyPlan;
import com.speedshift.api.repository.RentalAgencyRepository;
import com.speedshift.api.repository.RentalEventRepository;
import com.speedshift.api.repository.RentalVehicleRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class RentalService {
    private final RentalAgencyRepository agencies;
    private final RentalVehicleRepository vehicles;
    private final UserRepository users;
    private final RentalEventRepository events;
    private final NotificationService notifications;

    public RentalService(RentalAgencyRepository agencies, RentalVehicleRepository vehicles, UserRepository users,
                         RentalEventRepository events, NotificationService notifications) {
        this.agencies = agencies;
        this.vehicles = vehicles;
        this.users = users;
        this.events = events;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true)
    public AgencyResponse myAgency(User user) {
        return agencyResponse(ownAgency(user), null);
    }

    @Transactional
    public AgencyResponse saveAgency(User user, AgencyRequest request) {
        requireAgency(user);
        RentalAgency agency = agencies.findByOwnerId(user.getId()).orElseGet(RentalAgency::new);
        agency.setOwner(user);
        agency.setName(request.name().trim());
        ImageUrls.requireAllowed(request.logo().trim(), agency.getLogo());
        agency.setLogo(request.logo().trim());
        agency.setPhone(PhoneNumbers.normalizeMoroccan(request.phone()));
        agency.setEmail(request.email().trim());
        agency.setCity(request.city().trim());
        agency.setAddress(request.address().trim());
        agency.setDescription(request.description().trim());
        return agencyResponse(agencies.save(agency), null);
    }

    @Transactional(readOnly = true)
    public List<VehicleResponse> mine(User user) {
        requireAgency(user);
        return vehicles.findByAgencyOwnerIdOrderByCreatedAtDesc(user.getId()).stream().map(this::vehicleResponse).toList();
    }

    @Transactional(readOnly = true)
    public VehicleQuota quota(User user) {
        requireAgency(user);
        User current = users.findById(user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte introuvable."));
        Instant now = Instant.now();
        AgencyPlan plan = current.activeAgencyPlan(now);
        return new VehicleQuota(vehicles.countByAgencyOwnerId(user.getId()), AgencyPlans.vehicleLimit(current, now),
            plan == null ? null : plan.name(), plan == null ? null : current.getAgencyPlanUntil());
    }

    @Transactional
    public VehicleResponse saveVehicle(User user, Long id, VehicleRequest request) {
        if (id == null) {
            User locked = users.findByIdForUpdate(user.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte introuvable."));
            requireAgency(locked);
            Integer limit = AgencyPlans.vehicleLimit(locked, Instant.now());
            if (limit != null && vehicles.countByAgencyOwnerId(locked.getId()) >= limit) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Limite de véhicules atteinte. Passez à une offre supérieure.");
            }
        }
        RentalAgency agency = ownAgency(user);
        RentalVehicle vehicle = id == null ? new RentalVehicle() : ownedVehicle(id, user);
        if (id == null) {
            vehicle.setAgency(agency);
            vehicle.setCreatedAt(LocalDateTime.now());
        }
        vehicle.setTitle(request.title().trim());
        vehicle.setBrand(request.brand().trim());
        vehicle.setModel(request.model().trim());
        vehicle.setYear(request.year());
        vehicle.setCategory(request.category().trim());
        vehicle.setDailyPrice(request.dailyPrice());
        vehicle.setFuel(request.fuel());
        vehicle.setTransmission(request.transmission());
        vehicle.setStatus(request.status());
        ImageUrls.requireAll(request.photos(), List.copyOf(vehicle.getPhotos()));
        vehicle.getPhotos().clear();
        vehicle.getPhotos().addAll(request.photos());
        return vehicleResponse(vehicles.save(vehicle));
    }

    @Transactional
    public void deleteVehicle(User user, Long id) {
        vehicles.delete(ownedVehicle(id, user));
    }

    @Transactional(readOnly = true)
    public StoreResponse store(Long id) {
        RentalAgency agency = agencies.findById(id)
            .filter(a -> a.getOwner().isEnabled() && a.getOwner().getRole() == User.Role.AGENCY)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Agence introuvable."));
        List<VehicleResponse> available = available(id, null, null, null, null);
        return new StoreResponse(agencyResponse(agency, (long) available.size()), available);
    }

    /** Agences visibles : Premium d'abord, puis Pro, puis les autres par nom. */
    @Transactional(readOnly = true)
    public List<AgencyResponse> publicAgencies() {
        Instant now = Instant.now();
        Map<Long, Long> counts = vehicles.countActiveByAgency().stream()
            .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
        return agencies.findAll().stream()
            .filter(a -> a.getOwner().isEnabled() && a.getOwner().getRole() == User.Role.AGENCY)
            .sorted(Comparator.<RentalAgency>comparingInt(a -> AgencyPlans.rank(a.getOwner(), now))
                .thenComparing(RentalAgency::getName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(RentalAgency::getId))
            .map(a -> agencyResponse(a, counts.getOrDefault(a.getId(), 0L)))
            .toList();
    }

    /** Véhicules disponibles : ceux des agences Premium, puis Pro, en premier (plus récents d'abord dans chaque groupe). */
    @Transactional(readOnly = true)
    public List<VehicleResponse> available(Long agencyId, String city, BigDecimal min, BigDecimal max, String transmission) {
        if ((min != null && min.signum() < 0) || (max != null && max.signum() < 0)
            || (min != null && max != null && min.compareTo(max) > 0)
            || (transmission != null && !List.of("Manuelle", "Automatique").contains(transmission))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtres de location invalides.");
        }
        Instant now = Instant.now();
        return vehicles.findAll((root, query, cb) -> {
            var agency = root.join("agency");
            var owner = agency.join("owner");
            List<Predicate> filters = new ArrayList<>();
            filters.add(cb.equal(root.get("status"), RentalVehicle.Status.ACTIVE));
            filters.add(cb.isTrue(owner.get("enabled")));
            filters.add(cb.equal(owner.get("role"), User.Role.AGENCY));
            if (agencyId != null) filters.add(cb.equal(agency.get("id"), agencyId));
            if (city != null && !city.isBlank()) filters.add(cb.equal(cb.lower(agency.get("city")), city.trim().toLowerCase(Locale.ROOT)));
            if (min != null) filters.add(cb.greaterThanOrEqualTo(root.get("dailyPrice"), min));
            if (max != null) filters.add(cb.lessThanOrEqualTo(root.get("dailyPrice"), max));
            if (transmission != null) filters.add(cb.equal(root.get("transmission"), transmission));
            return cb.and(filters.toArray(Predicate[]::new));
        }, Sort.by(Sort.Direction.DESC, "createdAt", "id")).stream()
            .sorted(Comparator.comparingInt(v -> AgencyPlans.rank(v.getAgency().getOwner(), now)))
            .map(this::vehicleResponse)
            .toList();
    }

    /** Enregistre une interaction publique (fiche ouverte, WhatsApp, appel, e-mail) pour les statistiques de l'agence. */
    @Transactional
    public void recordEvent(Long vehicleId, RentalEvent.Type type, User user) {
        RentalVehicle vehicle = vehicles.findById(vehicleId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Véhicule introuvable."));
        RentalEvent event = new RentalEvent();
        event.setVehicleId(vehicle.getId());
        event.setAgencyId(vehicle.getAgency().getId());
        event.setType(type);
        event.setCreatedAt(LocalDateTime.now());
        // On ne retient l'utilisateur que pour les prises de contact : c'est ce qui ouvre le droit de noter l'agence.
        if (user != null && RentalEvent.Type.CONTACTS.contains(type)) event.setUserId(user.getId());
        events.save(event);
    }

    @Transactional(readOnly = true)
    public AgencyStats stats(User user, int days) {
        int period = days == 7 || days == 90 ? days : 30;
        RentalAgency agency = ownAgency(user);
        User owner = users.findById(user.getId()).orElse(user);
        LocalDateTime since = LocalDateTime.now().minusDays(period);
        LocalDateTime previousSince = since.minusDays(period);
        Map<RentalEvent.Type, Long> current = byType(events.countByType(agency.getId(), since));
        Map<RentalEvent.Type, Long> both = byType(events.countByType(agency.getId(), previousSince));
        long views = current.getOrDefault(RentalEvent.Type.VIEW, 0L);
        long whatsapp = current.getOrDefault(RentalEvent.Type.WHATSAPP, 0L);
        long calls = current.getOrDefault(RentalEvent.Type.CALL, 0L);
        long emails = current.getOrDefault(RentalEvent.Type.EMAIL, 0L);
        long previousViews = both.getOrDefault(RentalEvent.Type.VIEW, 0L) - views;
        long contactsBoth = both.entrySet().stream().filter(e -> e.getKey() != RentalEvent.Type.VIEW).mapToLong(Map.Entry::getValue).sum();
        long previousContacts = contactsBoth - (whatsapp + calls + emails);

        boolean detailed = owner.activeAgencyPlan(Instant.now()) != null;
        List<DayCount> daily = List.of();
        List<VehicleStats> perVehicle = List.of();
        if (detailed) {
            daily = events.dailyViews(agency.getId(), since).stream()
                .map(row -> new DayCount(String.valueOf(row[0]), ((Number) row[1]).longValue()))
                .toList();
            Map<Long, long[]> byVehicle = new HashMap<>();
            for (Object[] row : events.countByVehicleAndType(agency.getId(), since)) {
                long[] totals = byVehicle.computeIfAbsent((Long) row[0], id -> new long[2]);
                long count = ((Number) row[2]).longValue();
                if (row[1] == RentalEvent.Type.VIEW) totals[0] += count; else totals[1] += count;
            }
            perVehicle = vehicles.findByAgencyOwnerIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(v -> {
                    long[] totals = byVehicle.getOrDefault(v.getId(), new long[2]);
                    return new VehicleStats(v.getId(), v.getTitle(), totals[0], totals[1]);
                })
                .sorted(Comparator.comparingLong(VehicleStats::contacts).thenComparingLong(VehicleStats::views).reversed())
                .toList();
        }
        return new AgencyStats(period, views, whatsapp, calls, emails, Math.max(0, previousViews), Math.max(0, previousContacts),
            detailed, daily, perVehicle);
    }

    /** Demande d'offre envoyée aux administrateurs (le paiement se fait hors ligne, puis l'admin active l'offre). */
    @Transactional
    public void requestPlan(User user, AgencyPlan plan, SubscriptionPlans.Billing billing) {
        requireAgency(user);
        SubscriptionPlans.Billing period = billing == null ? SubscriptionPlans.Billing.MONTHLY : billing;
        if (period == SubscriptionPlans.Billing.TRIAL && plan != AgencyPlan.PRO) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'essai gratuit concerne l'offre Agence Pro.");
        }
        String agencyName = agencies.findByOwnerId(user.getId()).map(RentalAgency::getName).orElse("agence sans vitrine");
        String message = user.getFirstName() + " " + user.getLastName() + " (" + agencyName + ", " + user.getPhone()
            + ") demande l'offre " + AgencyPlans.label(plan) + " — " + AgencyPlans.priceText(plan, period) + ".";
        users.findByRoleOrderByCreatedAtDesc(User.Role.ADMIN).forEach(admin ->
            notifications.createNotification(admin.getId(), NotificationType.SYSTEM_ANNOUNCEMENT,
                "Demande d'offre " + AgencyPlans.label(plan), message, null, user.getId(), "/admin"));
    }

    private static Map<RentalEvent.Type, Long> byType(List<Object[]> rows) {
        return rows.stream().collect(Collectors.toMap(row -> (RentalEvent.Type) row[0], row -> ((Number) row[1]).longValue()));
    }

    private void requireAgency(User user) {
        if (user == null || user.getRole() != User.Role.AGENCY || !user.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Compte agence requis.");
        }
    }

    private RentalAgency ownAgency(User user) {
        requireAgency(user);
        return agencies.findByOwnerId(user.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Configurez d'abord votre magasin."));
    }

    private RentalVehicle ownedVehicle(Long id, User user) {
        requireAgency(user);
        RentalVehicle vehicle = vehicles.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Véhicule introuvable."));
        if (!vehicle.getAgency().getOwner().getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce véhicule appartient à une autre agence.");
        }
        return vehicle;
    }

    static AgencyResponse agencyResponse(RentalAgency agency, Long activeVehicles) {
        AgencyPlan plan = agency.getOwner() == null ? null : agency.getOwner().activeAgencyPlan(Instant.now());
        return new AgencyResponse(agency.getId(), agency.getName(), agency.getLogo(), agency.getPhone(),
            agency.getEmail(), agency.getCity(), agency.getAddress(), agency.getDescription(),
            plan == null ? null : plan.name(), activeVehicles);
    }

    private VehicleResponse vehicleResponse(RentalVehicle vehicle) {
        return new VehicleResponse(vehicle.getId(), vehicle.getTitle(), vehicle.getBrand(), vehicle.getModel(),
            vehicle.getYear(), vehicle.getCategory(), vehicle.getDailyPrice(), vehicle.getFuel(),
            vehicle.getTransmission(), vehicle.getStatus(), List.copyOf(vehicle.getPhotos()), agencyResponse(vehicle.getAgency(), null));
    }
}
