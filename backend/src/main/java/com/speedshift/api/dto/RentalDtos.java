package com.speedshift.api.dto;

import com.speedshift.api.entity.RentalVehicle.Status;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;

public class RentalDtos {
    public record AgencyRequest(
        @NotBlank @Size(max = 120) String name,
        @NotBlank @Size(max = 1000) String logo,
        @NotBlank @Pattern(regexp = "(?:\\+212|0)[567][0-9]{8}") String phone,
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(max = 120) String city,
        @NotBlank @Size(max = 255) String address,
        @NotBlank @Size(max = 2000) String description
    ) {}

    /**
     * {@code plan} : offre active (PRO, PREMIUM) ou null ; {@code activeVehicles} : véhicules disponibles,
     * renseigné dans les listes publiques (null ailleurs).
     */
    public record AgencyResponse(Long id, String name, String logo, String phone, String email,
        String city, String address, String description, String plan, Long activeVehicles) {}

    public record VehicleRequest(
        @NotBlank @Size(max = 180) String title,
        @NotBlank @Size(max = 100) String brand,
        @NotBlank @Size(max = 100) String model,
        @NotNull @Min(1900) @Max(2100) Integer year,
        @NotBlank @Size(max = 50) String category,
        @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal dailyPrice,
        @NotBlank @Pattern(regexp = "Diesel|Essence|Hybride|Électrique") String fuel,
        @NotBlank @Pattern(regexp = "Manuelle|Automatique") String transmission,
        @NotNull Status status,
        @NotEmpty @Size(max = 5) List<@NotBlank @Size(max = 1000) String> photos
    ) {}

    public record VehicleResponse(Long id, String title, String brand, String model, int year,
        String category, BigDecimal dailyPrice, String fuel, String transmission, Status status,
        List<String> photos, AgencyResponse agency) {}

    public record StoreResponse(AgencyResponse agency, List<VehicleResponse> vehicles) {}

    /** {@code limit} null = illimité (Agence Premium). */
    public record VehicleQuota(long count, Integer limit, String plan, java.time.Instant planUntil) {}

    public record RentalEventRequest(@NotNull com.speedshift.api.entity.RentalEvent.Type type) {}

    public record AgencyPlanRequest(@NotNull com.speedshift.api.entity.User.AgencyPlan plan,
        com.speedshift.api.service.SubscriptionPlans.Billing billing) {}

    public record VehicleStats(Long vehicleId, String title, long views, long contacts) {}

    public record DayCount(String date, long count) {}

    /**
     * Statistiques des {@code days} derniers jours ; « previous » couvre la période d'avant.
     * {@code detailed} : courbe et détail par véhicule, réservés aux offres Agence Pro et Premium.
     */
    public record AgencyStats(int days, long views, long whatsapp, long calls, long emails,
        long previousViews, long previousContacts, boolean detailed, List<DayCount> dailyViews, List<VehicleStats> vehicles) {}
}
