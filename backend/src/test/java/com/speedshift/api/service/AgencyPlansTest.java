package com.speedshift.api.service;

import com.speedshift.api.dto.RentalDtos.VehicleRequest;
import com.speedshift.api.entity.RentalAgency;
import com.speedshift.api.entity.RentalVehicle;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.AgencyPlan;
import com.speedshift.api.repository.RentalAgencyRepository;
import com.speedshift.api.repository.RentalEventRepository;
import com.speedshift.api.repository.RentalVehicleRepository;
import com.speedshift.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AgencyPlansTest {
    private final Instant now = Instant.now();

    private User agency(AgencyPlan plan, Instant until) {
        User user = User.builder().id(1L).role(User.Role.AGENCY).enabled(true).rentalVehicleLimit(5).build();
        user.setAgencyPlan(plan);
        user.setAgencyPlanUntil(until);
        return user;
    }

    @Test
    void vehicleLimitDependsOnActivePlan() {
        assertEquals(5, AgencyPlans.vehicleLimit(agency(null, null), now));
        assertEquals(25, AgencyPlans.vehicleLimit(agency(AgencyPlan.PRO, now.plus(Duration.ofDays(3))), now));
        assertNull(AgencyPlans.vehicleLimit(agency(AgencyPlan.PREMIUM, now.plus(Duration.ofDays(3))), now));
        assertEquals(5, AgencyPlans.vehicleLimit(agency(AgencyPlan.PREMIUM, now.minus(Duration.ofDays(1))), now), "offre expirée");
    }

    @Test
    void premiumAgenciesRankFirst() {
        assertEquals(0, AgencyPlans.rank(agency(AgencyPlan.PREMIUM, now.plusSeconds(60)), now));
        assertEquals(1, AgencyPlans.rank(agency(AgencyPlan.PRO, now.plusSeconds(60)), now));
        assertEquals(2, AgencyPlans.rank(agency(null, null), now));
        assertEquals("2990 DH/an", AgencyPlans.priceText(AgencyPlan.PRO, SubscriptionPlans.Billing.YEARLY));
    }

    @Test
    void premiumAgencyIsNotBlockedByTheFreeLimit() {
        UserRepository users = mock(UserRepository.class);
        RentalVehicleRepository vehicles = mock(RentalVehicleRepository.class);
        RentalAgencyRepository agencies = mock(RentalAgencyRepository.class);
        RentalService service = new RentalService(agencies, vehicles, users, mock(RentalEventRepository.class), mock(NotificationService.class));
        VehicleRequest request = new VehicleRequest("Clio", "Renault", "Clio", 2022, "Citadine", new BigDecimal("250"),
            "Diesel", "Manuelle", RentalVehicle.Status.ACTIVE, List.of("/uploads/photo.jpg"));
        RentalAgency store = new RentalAgency();
        store.setId(9L);
        when(vehicles.countByAgencyOwnerId(1L)).thenReturn(40L);
        when(vehicles.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(agencies.findByOwnerId(1L)).thenReturn(Optional.of(store));

        User free = agency(null, null);
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(free));
        assertThrows(ResponseStatusException.class, () -> service.saveVehicle(free, null, request));

        User premium = agency(AgencyPlan.PREMIUM, now.plus(Duration.ofDays(30)));
        store.setOwner(premium);
        when(users.findByIdForUpdate(1L)).thenReturn(Optional.of(premium));
        assertEquals("Clio", service.saveVehicle(premium, null, request).title());
    }
}
