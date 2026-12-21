package com.speedshift.api.service;

import com.speedshift.api.dto.AdminDtos.AgencySummary;
import com.speedshift.api.dto.AdminDtos.AgencyVehicleSummary;
import com.speedshift.api.dto.RentalDtos.AgencyResponse;
import com.speedshift.api.entity.RentalAgency;
import com.speedshift.api.entity.RentalVehicle;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.RentalAgencyRepository;
import com.speedshift.api.repository.RentalVehicleRepository;
import com.speedshift.api.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AdminAgencyService {
    private final UserRepository users;
    private final RentalAgencyRepository agencies;
    private final RentalVehicleRepository vehicles;
    private final NotificationService notifications;

    public AdminAgencyService(UserRepository users, RentalAgencyRepository agencies, RentalVehicleRepository vehicles,
                              NotificationService notifications) {
        this.users = users;
        this.agencies = agencies;
        this.vehicles = vehicles;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true)
    public List<AgencySummary> list() {
        Map<Long, RentalAgency> stores = agencies.findAll().stream()
            .collect(Collectors.toMap(a -> a.getOwner().getId(), Function.identity()));
        Map<Long, List<AgencyVehicleSummary>> byOwner = vehicles.findAll().stream()
            .collect(Collectors.groupingBy(v -> v.getAgency().getOwner().getId(),
                Collectors.mapping(this::vehicleSummary, Collectors.toList())));
        return users.findByRoleOrderByCreatedAtDesc(User.Role.AGENCY).stream()
            .map(user -> new AgencySummary(user.getId(), user.getFirstName(), user.getLastName(), user.getEmail(),
                user.getPhone(), user.isEnabled(), user.isEmailVerified(), user.getCreatedAt(),
                user.getRentalVehicleLimit(), storeResponse(stores.get(user.getId())),
                byOwner.getOrDefault(user.getId(), List.of()),
                user.activeAgencyPlan(java.time.Instant.now()) == null ? null : user.getAgencyPlan().name(),
                user.activeAgencyPlan(java.time.Instant.now()) == null ? null : user.getAgencyPlanUntil()))
            .toList();
    }

    /**
     * Active (ou prolonge) une offre agence pour {@code days} jours ; {@code plan} null ou 0 jour la retire.
     * Une même offre encore active est prolongée à partir de sa date de fin.
     */
    @Transactional
    public void setPlan(Long userId, User.AgencyPlan plan, int days) {
        User user = users.findByIdForUpdate(userId)
            .filter(u -> u.getRole() == User.Role.AGENCY)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte agence introuvable."));
        java.time.Instant now = java.time.Instant.now();
        if (plan == null || days <= 0) {
            user.setAgencyPlan(null);
            user.setAgencyPlanUntil(null);
        } else {
            java.time.Instant from = user.activeAgencyPlan(now) == plan ? user.getAgencyPlanUntil() : now;
            user.setAgencyPlan(plan);
            user.setAgencyPlanUntil(from.plus(java.time.Duration.ofDays(days)));
            String perks = plan == User.AgencyPlan.PREMIUM
                ? "véhicules illimités, place en tête des résultats et « Agences à la une »"
                : "jusqu'à " + AgencyPlans.PRO_VEHICLE_LIMIT + " véhicules, placement prioritaire et statistiques détaillées";
            notifications.createNotification(user.getId(), com.speedshift.api.entity.Notification.NotificationType.SUBSCRIPTION_PROMOTION,
                "Offre " + AgencyPlans.label(plan) + " activée",
                "Votre offre " + AgencyPlans.label(plan) + " est active : " + perks + ".", null, null, "/agence");
        }
        user.setUpdatedAt(java.time.LocalDateTime.now());
        users.save(user);
    }

    @Transactional
    public void setLimit(Long userId, int limit) {
        User user = users.findByIdForUpdate(userId)
            .filter(u -> u.getRole() == User.Role.AGENCY)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte agence introuvable."));
        user.setRentalVehicleLimit(limit);
        user.setUpdatedAt(java.time.LocalDateTime.now());
        users.save(user);
    }

    private AgencyResponse storeResponse(RentalAgency agency) {
        return agency == null ? null : RentalService.agencyResponse(agency, null);
    }

    private AgencyVehicleSummary vehicleSummary(RentalVehicle vehicle) {
        return new AgencyVehicleSummary(vehicle.getId(), vehicle.getTitle(), vehicle.getStatus().name(), vehicle.getDailyPrice());
    }
}
