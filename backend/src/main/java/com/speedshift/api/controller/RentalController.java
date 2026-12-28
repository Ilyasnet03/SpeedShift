package com.speedshift.api.controller;

import com.speedshift.api.dto.RentalDtos.*;
import com.speedshift.api.entity.User;
import com.speedshift.api.security.RateLimitFilter;
import com.speedshift.api.security.RateLimiter;
import com.speedshift.api.service.RentalService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

@RestController
@RequestMapping("/api")
public class RentalController {
    private final RentalService rentals;
    private final RateLimiter rateLimiter;

    private final com.speedshift.api.security.ActionLimiter limits;

    public RentalController(RentalService rentals, RateLimiter rateLimiter, com.speedshift.api.security.ActionLimiter limits) {
        this.limits = limits;
        this.rentals = rentals;
        this.rateLimiter = rateLimiter;
    }

    /** Statistiques des agences : une interaction de chaque type par visiteur et par véhicule toutes les 30 minutes. */
    @PostMapping("/public/rentals/{id}/events")
    public ResponseEntity<Void> event(@PathVariable Long id, @Valid @RequestBody RentalEventRequest request, HttpServletRequest http,
                                      @AuthenticationPrincipal User user) {
        // Un compte connecté a son propre compteur : son contact est bien enregistré même si un visiteur anonyme
        // de la même adresse IP vient d'ouvrir le même véhicule.
        String who = user != null ? "user-" + user.getId() : RateLimitFilter.clientIp(http);
        String key = "rental-event:" + who + ":" + id + ":" + request.type();
        if (rateLimiter.tryAcquire(key, 1, Duration.ofMinutes(30)) == 0) {
            rentals.recordEvent(id, request.type(), user);
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/public/rentals")
    public List<VehicleResponse> available(@RequestParam(required = false) String city,
        @RequestParam(required = false) BigDecimal minPrice, @RequestParam(required = false) BigDecimal maxPrice,
        @RequestParam(required = false) String transmission) {
        return rentals.available(null, city, minPrice, maxPrice, transmission);
    }

    @GetMapping("/public/rental-agencies/{id}")
    public StoreResponse store(@PathVariable Long id) {
        return rentals.store(id);
    }

    @GetMapping("/public/rental-agencies")
    public List<AgencyResponse> agencies() {
        return rentals.publicAgencies();
    }

    @GetMapping("/agency")
    public AgencyResponse myAgency(@AuthenticationPrincipal User user) {
        return rentals.myAgency(user);
    }

    @PutMapping("/agency")
    public AgencyResponse saveAgency(@AuthenticationPrincipal User user, @Valid @RequestBody AgencyRequest request) {
        return rentals.saveAgency(user, request);
    }

    @GetMapping("/agency/vehicles")
    public List<VehicleResponse> mine(@AuthenticationPrincipal User user) {
        return rentals.mine(user);
    }

    @GetMapping("/agency/vehicle-quota")
    public VehicleQuota quota(@AuthenticationPrincipal User user) {
        return rentals.quota(user);
    }

    @GetMapping("/agency/stats")
    public AgencyStats stats(@AuthenticationPrincipal User user, @RequestParam(defaultValue = "30") int days) {
        return rentals.stats(user, days);
    }

    @PostMapping("/agency/plan-request")
    public ResponseEntity<Void> planRequest(@AuthenticationPrincipal User user, @Valid @RequestBody AgencyPlanRequest request) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.ADMIN_REQUEST);
        rentals.requestPlan(user, request.plan(), request.billing());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/agency/vehicles")
    public VehicleResponse create(@AuthenticationPrincipal User user, @Valid @RequestBody VehicleRequest request) {
        return rentals.saveVehicle(user, null, request);
    }

    @PutMapping("/agency/vehicles/{id}")
    public VehicleResponse update(@AuthenticationPrincipal User user, @PathVariable Long id, @Valid @RequestBody VehicleRequest request) {
        return rentals.saveVehicle(user, id, request);
    }

    @DeleteMapping("/agency/vehicles/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal User user, @PathVariable Long id) {
        rentals.deleteVehicle(user, id);
        return ResponseEntity.noContent().build();
    }
}
