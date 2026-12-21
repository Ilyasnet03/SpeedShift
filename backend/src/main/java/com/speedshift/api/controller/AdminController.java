package com.speedshift.api.controller;

import com.speedshift.api.dto.AdminDtos.DashboardStats;
import com.speedshift.api.dto.AdminDtos.EnabledUpdate;
import com.speedshift.api.dto.AdminDtos.ListingStatusUpdate;
import com.speedshift.api.dto.AdminDtos.ListingSummary;
import com.speedshift.api.dto.AdminDtos.ListingViewSummary;
import com.speedshift.api.dto.AdminDtos.RoleUpdate;
import com.speedshift.api.dto.AdminDtos.PremiumUpdate;
import com.speedshift.api.dto.AdminDtos.ProUpdate;
import com.speedshift.api.dto.AdminDtos.CertificationUpdate;
import com.speedshift.api.dto.AdminDtos.SiteVisitSummary;
import com.speedshift.api.dto.AdminDtos.ActivityStats;
import com.speedshift.api.dto.AdminDtos.AdminOverview;
import com.speedshift.api.dto.VisitorAnalyticsDtos;
import com.speedshift.api.service.AdminOverviewService;
import com.speedshift.api.service.AdminAgencyService;
import com.speedshift.api.service.VisitorAnalyticsService;
import com.speedshift.api.service.SiteVisitCleanupJob;
import com.speedshift.api.dto.AdminDtos.AgencySummary;
import com.speedshift.api.dto.AdminDtos.RentalVehicleLimitUpdate;
import com.speedshift.api.repository.SiteVisitRepository;
import com.speedshift.api.repository.VisitorActivityRepository;
import com.speedshift.api.repository.ListingViewRepository;
import java.time.LocalDate;
import org.springframework.data.domain.PageRequest;
import com.speedshift.api.dto.AdminDtos.UserSummary;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.Role;
import com.speedshift.api.service.AdminService;
import com.speedshift.api.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;

    private final ListingViewRepository listingViewRepository;

    private final SiteVisitRepository siteVisitRepository;

    private final AuditService auditService;

    private final VisitorActivityRepository activityRepository;

    private final AdminOverviewService overviewService;
    
    private final AdminAgencyService agencyService;
    
    private final VisitorAnalyticsService visitorAnalyticsService;

    public AdminController(AdminService adminService, ListingViewRepository listingViewRepository, SiteVisitRepository siteVisitRepository, AuditService auditService, VisitorActivityRepository activityRepository, AdminOverviewService overviewService, AdminAgencyService agencyService, VisitorAnalyticsService visitorAnalyticsService) {
        this.agencyService = agencyService;
        this.overviewService = overviewService;
        this.adminService = adminService;
        this.listingViewRepository = listingViewRepository;
        this.siteVisitRepository = siteVisitRepository;
        this.auditService = auditService;
        this.activityRepository = activityRepository;
        this.visitorAnalyticsService = visitorAnalyticsService;
    }

    @GetMapping("/overview")
    public AdminOverview getOverview() {
        return overviewService.getOverview();
    }

    @GetMapping("/activity")
    public ActivityStats getActivity(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        if (from.isAfter(to)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date de début doit précéder la date de fin.");
        }
        LocalDate oldest = LocalDate.now().minusDays(SiteVisitCleanupJob.RETENTION_DAYS - 1L);
        LocalDate start = from.isBefore(oldest) ? oldest : from;
        if (start.isAfter(to)) {
            return new ActivityStats(0, 0, List.of(), List.of());
        }
        var visitStart = start.atStartOfDay();
        var visitEnd = to.plusDays(1).atStartOfDay();
        long visitors = siteVisitRepository.countUniqueVisitors(visitStart, visitEnd);
        long average = visitors == 0 ? 0 : activityRepository.totalSecondsForVisitors(start, to, visitStart, visitEnd) / visitors;
        return new ActivityStats(visitors, average, activityRepository.perUser(start, to),
            activityRepository.perAnonymousVisitor(start, to, visitStart, visitEnd));
    }

    @GetMapping("/visits")
    public List<SiteVisitSummary> getSiteVisits() {
        return siteVisitRepository.findRecent(PageRequest.of(0, 500));
    }

    @GetMapping("/visitors/count")
    public ResponseEntity<VisitorAnalyticsDtos.VisitorCountResponse> getTotalVisitorsCount() {
        long count = visitorAnalyticsService.getTotalUniqueVisitors();
        return ResponseEntity.ok(new VisitorAnalyticsDtos.VisitorCountResponse(count));
    }

    @GetMapping("/visitors/stats")
    public ResponseEntity<VisitorAnalyticsDtos.VisitorStatsResponse> getVisitorStats(
        @RequestParam(defaultValue = "30") int days
    ) {
        if (days < 1 || days > 365) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "La période doit être comprise entre 1 et 365 jours.");
        }
        return ResponseEntity.ok(visitorAnalyticsService.getVisitorStats(days));
    }

    @GetMapping("/views")
    public List<ListingViewSummary> getListingViews() {
        return listingViewRepository.findRecent(PageRequest.of(0, 500));
    }

    @GetMapping("/stats")
    public DashboardStats getDashboardStats() {
        return adminService.getDashboardStats();
    }

    @GetMapping("/users")
    public List<UserSummary> getUsers() {
        return adminService.getUsers();
    }

    @GetMapping("/agencies")
    public List<AgencySummary> getAgencies() {
        return agencyService.list();
    }

    @PatchMapping("/agencies/{userId}/vehicle-limit")
    public void setAgencyVehicleLimit(@PathVariable Long userId, @Valid @RequestBody RentalVehicleLimitUpdate request,
        @AuthenticationPrincipal User actor) {
        agencyService.setLimit(userId, request.limit());
        auditService.log(actor, "AGENCY_VEHICLE_LIMIT", "USER", userId, "Limite : " + request.limit());
    }

    @PatchMapping("/agencies/{userId}/plan")
    public void setAgencyPlan(@PathVariable Long userId, @Valid @RequestBody com.speedshift.api.dto.AdminDtos.AgencyPlanUpdate request,
        @AuthenticationPrincipal User actor) {
        agencyService.setPlan(userId, request.plan(), request.days());
        auditService.log(actor, "AGENCY_PLAN", "USER", userId,
            request.plan() == null || request.days() == 0 ? "Offre retirée" : request.plan() + " +" + request.days() + " j");
    }

    @PatchMapping("/users/{id}/enabled")
    public UserSummary setUserEnabled(
        @PathVariable Long id,
        @Valid @RequestBody EnabledUpdate request,
        @AuthenticationPrincipal User actor
    ) {
        UserSummary result = adminService.setUserEnabled(id, request.enabled(), actor);
        auditService.log(actor, request.enabled() ? "USER_ENABLED" : "USER_DISABLED", "USER", id, result.email());
        return result;
    }

    @PatchMapping("/users/{id}/role")
    public UserSummary setUserRole(
        @PathVariable Long id,
        @Valid @RequestBody RoleUpdate request,
        @AuthenticationPrincipal User actor
    ) {
        UserSummary result = adminService.setUserRole(id, Role.valueOf(request.role()), actor);
        auditService.log(actor, "USER_ROLE", "USER", id, result.email() + " → " + request.role());
        return result;
    }

    @PatchMapping("/users/{id}/premium")
    public UserSummary setUserPremium(@PathVariable Long id, @Valid @RequestBody PremiumUpdate request, @AuthenticationPrincipal User actor) {
        if (request.active() != (request.premiumUntil() != null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une date d'expiration est requise pour activer le premium.");
        }
        UserSummary result = adminService.setPremiumUntil(id, request.premiumUntil());
        auditService.log(actor, "USER_PREMIUM", "USER", id, result.email() + " → " + request.premiumUntil());
        return result;
    }

    @PatchMapping("/users/{id}/pro")
    public UserSummary setUserPro(@PathVariable Long id, @Valid @RequestBody ProUpdate request, @AuthenticationPrincipal User actor) {
        if (request.active() != (request.premiumUntil() != null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une date d'expiration est requise pour activer le Pro.");
        }
        if (request.plan() == User.SubscriptionPlan.PREMIUM) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Niveau Pro invalide.");
        }
        UserSummary result = adminService.setProUntil(id, request.premiumUntil(), request.plan());
        auditService.log(actor, "USER_PRO", "USER", id, result.email() + " -> " + result.proPlan() + " " + request.premiumUntil());
        return result;
    }

    @PatchMapping("/users/{id}/certification")
    public UserSummary setUserCertification(@PathVariable Long id, @Valid @RequestBody CertificationUpdate request, @AuthenticationPrincipal User actor) {
        UserSummary result = adminService.setCertification(id, request.certified());
        auditService.log(actor, "USER_CERTIFICATION", "USER", id, result.email() + " → " + request.certified());
        return result;
    }

    @DeleteMapping("/users/{id}")
    public void deleteUser(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        adminService.deleteUser(id, actor);
        auditService.log(actor, "USER_DELETED", "USER", id, null);
    }

    @GetMapping("/listings")
    public List<ListingSummary> getListings() {
        return adminService.getListings();
    }

    @PatchMapping("/listings/{id}/status")
    public ListingSummary setListingStatus(
        @PathVariable Long id,
        @Valid @RequestBody ListingStatusUpdate request,
        @AuthenticationPrincipal User actor
    ) {
        ListingSummary result = adminService.setListingStatus(id, request.status());
        auditService.log(actor, "LISTING_STATUS", "LISTING", id, result.title() + " → " + request.status());
        return result;
    }

    @DeleteMapping("/listings/{id}")
    public void deleteListing(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        adminService.deleteListing(id);
        auditService.log(actor, "LISTING_DELETED", "LISTING", id, null);
    }
}
