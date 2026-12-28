package com.speedshift.api.controller;

import com.speedshift.api.dto.FeatureDtos.ConversationDetail;
import com.speedshift.api.dto.FeatureDtos.ConversationSummary;
import com.speedshift.api.dto.FeatureDtos.EventRequest;
import com.speedshift.api.dto.FeatureDtos.ListingStats;
import com.speedshift.api.dto.AdminDtos.AdminListingStats;
import com.speedshift.api.dto.AdminDtos.ViewAdjustmentRequest;
import com.speedshift.api.dto.AdminDtos.ViewScheduleRequest;
import com.speedshift.api.dto.AdminDtos.ViewScheduleState;
import com.speedshift.api.dto.FeatureDtos.MessageRequest;
import com.speedshift.api.dto.FeatureDtos.ReportRequest;
import com.speedshift.api.dto.FeatureDtos.ReviewRequest;
import com.speedshift.api.dto.FeatureDtos.ReviewsResponse;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.ListingEventService;
import com.speedshift.api.service.ListingViewScheduleService;
import com.speedshift.api.service.MessagingService;
import com.speedshift.api.service.ReportService;
import com.speedshift.api.service.ReviewService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class EngagementController {

    private final ReviewService reviewService;
    private final ReportService reportService;
    private final ListingEventService eventService;
    private final MessagingService messagingService;
    private final ListingViewScheduleService viewScheduleService;

    private final com.speedshift.api.security.RateLimiter rateLimiter;
    private final com.speedshift.api.security.ActionLimiter limits;

    public EngagementController(ReviewService reviewService, ReportService reportService,
                                ListingEventService eventService, MessagingService messagingService,
                                ListingViewScheduleService viewScheduleService,
                                com.speedshift.api.security.RateLimiter rateLimiter,
                                com.speedshift.api.security.ActionLimiter limits) {
        this.rateLimiter = rateLimiter;
        this.limits = limits;
        this.reviewService = reviewService;
        this.reportService = reportService;
        this.eventService = eventService;
        this.messagingService = messagingService;
        this.viewScheduleService = viewScheduleService;
    }

    @GetMapping("/sellers/{sellerId}/reviews")
    public ReviewsResponse getReviews(@PathVariable Long sellerId, @AuthenticationPrincipal User viewer) {
        return reviewService.getReviews(sellerId, viewer);
    }

    @PostMapping("/sellers/{sellerId}/reviews")
    public ReviewsResponse saveReview(@PathVariable Long sellerId, @Valid @RequestBody ReviewRequest request, @AuthenticationPrincipal User reviewer) {
        limits.check(reviewer, com.speedshift.api.security.ActionLimiter.Action.REVIEW);
        return reviewService.saveReview(sellerId, request, reviewer);
    }

    @DeleteMapping("/sellers/{sellerId}/reviews")
    public ReviewsResponse deleteReview(@PathVariable Long sellerId, @AuthenticationPrincipal User reviewer) {
        return reviewService.deleteReview(sellerId, reviewer);
    }

    /** Avis sur une agence de location : lecture publique, écriture réservée aux clients qui l'ont contactée. */
    @GetMapping("/public/rental-agencies/{agencyId}/reviews")
    public ReviewsResponse getAgencyReviews(@PathVariable Long agencyId, @AuthenticationPrincipal User viewer) {
        return reviewService.getAgencyReviews(agencyId, viewer);
    }

    @PostMapping("/rental-agencies/{agencyId}/reviews")
    public ReviewsResponse saveAgencyReview(@PathVariable Long agencyId, @Valid @RequestBody ReviewRequest request, @AuthenticationPrincipal User reviewer) {
        limits.check(reviewer, com.speedshift.api.security.ActionLimiter.Action.REVIEW);
        return reviewService.saveAgencyReview(agencyId, request, reviewer);
    }

    @DeleteMapping("/rental-agencies/{agencyId}/reviews")
    public ReviewsResponse deleteAgencyReview(@PathVariable Long agencyId, @AuthenticationPrincipal User reviewer) {
        return reviewService.deleteAgencyReview(agencyId, reviewer);
    }

    @PostMapping("/listings/{id}/report")
    public ResponseEntity<Void> report(@PathVariable Long id, @Valid @RequestBody ReportRequest request, @AuthenticationPrincipal User reporter) {
        limits.check(reporter, com.speedshift.api.security.ActionLimiter.Action.REPORT);
        reportService.report(id, request, reporter);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/listings/{id}/events")
    public ResponseEntity<Void> recordEvent(@PathVariable Long id, @Valid @RequestBody EventRequest request, @AuthenticationPrincipal User actor,
                                            jakarta.servlet.http.HttpServletRequest http) {
        // Un clic de chaque type par visiteur et par annonce toutes les 30 minutes, comme pour les locations.
        String visitor = actor != null ? "u" + actor.getId() : com.speedshift.api.security.RateLimitFilter.clientIp(http);
        if (rateLimiter.tryAcquire("listing-event:" + visitor + ":" + id + ":" + request.type(), 1, java.time.Duration.ofMinutes(30)) == 0) {
            eventService.record(id, request.type(), actor);
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/listings/mine/stats")
    public List<ListingStats> myStats(@AuthenticationPrincipal User seller) {
        return eventService.statsFor(seller);
    }

    @GetMapping("/admin/listings/{id}/stats")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public AdminListingStats adminListingStats(@PathVariable Long id) {
        return eventService.statsForListing(id);
    }

    @PostMapping("/admin/listings/{id}/view-adjustments")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> addViewAdjustment(@PathVariable Long id, @Valid @RequestBody ViewAdjustmentRequest request,
                                                   @AuthenticationPrincipal User actor) {
        eventService.addViewAdjustment(id, request.amount(), actor);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/admin/listings/{id}/view-schedule")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public ViewScheduleState viewSchedule(@PathVariable Long id) {
        return viewScheduleService.get(id);
    }

    @PutMapping("/admin/listings/{id}/view-schedule")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> scheduleViews(@PathVariable Long id, @Valid @RequestBody ViewScheduleRequest request,
                                              @AuthenticationPrincipal User actor) {
        viewScheduleService.start(id, request.target(), request.durationHours(), actor);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/admin/listings/{id}/view-schedule")
    @org.springframework.security.access.prepost.PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> cancelViewSchedule(@PathVariable Long id, @AuthenticationPrincipal User actor) {
        viewScheduleService.cancel(id, actor);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/conversations")
    public List<ConversationSummary> conversations(@AuthenticationPrincipal User user) {
        return messagingService.list(user);
    }

    @GetMapping("/conversations/unread-count")
    public Map<String, Long> unreadCount(@AuthenticationPrincipal User user) {
        return Map.of("count", messagingService.unreadCount(user));
    }

    @GetMapping("/conversations/{id}")
    public ConversationDetail conversation(@PathVariable Long id, @AuthenticationPrincipal User user) {
        return messagingService.open(id, user);
    }

    @PostMapping("/conversations/{id}/messages")
    public ConversationDetail sendMessage(@PathVariable Long id, @Valid @RequestBody MessageRequest request, @AuthenticationPrincipal User user) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.MESSAGE);
        return messagingService.send(id, request.body(), user);
    }

    @PostMapping("/listings/{id}/conversations")
    public ConversationDetail startConversation(@PathVariable Long id, @Valid @RequestBody MessageRequest request, @AuthenticationPrincipal User buyer) {
        limits.check(buyer, com.speedshift.api.security.ActionLimiter.Action.CONVERSATION);
        return messagingService.start(id, request.body(), buyer);
    }

    /** « Faire une offre » depuis l'annonce : ouvre la conversation avec le vendeur si besoin. */
    @PostMapping("/listings/{id}/offers")
    public ConversationDetail startOffer(@PathVariable Long id, @Valid @RequestBody com.speedshift.api.dto.FeatureDtos.OfferRequest request, @AuthenticationPrincipal User buyer) {
        limits.check(buyer, com.speedshift.api.security.ActionLimiter.Action.CONVERSATION);
        return messagingService.startOffer(id, request.amount(), buyer);
    }

    /** Nouvelle offre ou contre-offre dans une conversation existante. */
    @PostMapping("/conversations/{id}/offers")
    public ConversationDetail offer(@PathVariable Long id, @Valid @RequestBody com.speedshift.api.dto.FeatureDtos.OfferRequest request, @AuthenticationPrincipal User user) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.MESSAGE);
        return messagingService.offer(id, request.amount(), user);
    }

    @PostMapping("/conversations/{id}/offers/{messageId}/answer")
    public ConversationDetail answerOffer(@PathVariable Long id, @PathVariable Long messageId, @Valid @RequestBody com.speedshift.api.dto.FeatureDtos.OfferAnswer request,
                                          @AuthenticationPrincipal User user) {
        limits.check(user, com.speedshift.api.security.ActionLimiter.Action.MESSAGE);
        return messagingService.answerOffer(id, messageId, request.accept(), user);
    }
}
