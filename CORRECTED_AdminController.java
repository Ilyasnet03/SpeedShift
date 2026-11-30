package com.speedshift.api.controller;

import com.speedshift.api.dto.VisitorAnalyticsDtos;
import com.speedshift.api.service.VisitorAnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("isAuthenticated()")
public class AdminController {

    private final VisitorAnalyticsService visitorAnalyticsService;

    public AdminController(VisitorAnalyticsService visitorAnalyticsService) {
        this.visitorAnalyticsService = visitorAnalyticsService;
    }

    // ✅ FAILLE #3 FIXÉE: @PreAuthorize("hasRole('ADMIN')") ajouté
    @GetMapping("/visitors/count")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<VisitorAnalyticsDtos.VisitorCountResponse> getTotalVisitorsCount() {
        long count = visitorAnalyticsService.getTotalUniqueVisitors();
        return ResponseEntity.ok(new VisitorAnalyticsDtos.VisitorCountResponse(count));
    }

    @GetMapping("/visitors/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<VisitorAnalyticsDtos.VisitorStatsResponse> getVisitorStats(
            @RequestParam(defaultValue = "30")
            @Min(value = 1, message = "Le minimum de jours est 1")
            @Max(value = 365, message = "Le maximum de jours est 365")
            int days
    ) {
        return ResponseEntity.ok(visitorAnalyticsService.getVisitorStats(days));
    }
}
