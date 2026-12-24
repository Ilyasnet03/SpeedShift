package com.speedshift.api;

import com.speedshift.api.entity.User;
import com.speedshift.api.entity.Notification;
import com.speedshift.api.entity.SiteVisit;
import com.speedshift.api.entity.VisitorActivity;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingViewScheduleRepository;
import com.speedshift.api.repository.NotificationRepository;
import com.speedshift.api.repository.SiteVisitRepository;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.repository.VisitorActivityRepository;
import com.speedshift.api.service.JwtService;
import com.speedshift.api.service.NotificationService;
import com.speedshift.api.service.SiteVisitCleanupJob;
import com.speedshift.api.service.SubscriptionService;
import com.speedshift.api.service.ListingViewScheduleService;
import com.speedshift.api.service.ListingViewScheduleJob;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.sql.DriverManager;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:premiumtest;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminPremiumIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private NotificationService notifications;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private SiteVisitRepository visits;
    @Autowired private VisitorActivityRepository activity;
    @Autowired private SiteVisitCleanupJob cleanup;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ListingRepository listings;
    @Autowired private SubscriptionService subscriptions;
    @Autowired private ListingViewScheduleService viewSchedules;
    @Autowired private ListingViewScheduleRepository scheduleRepository;
    @Autowired private ListingViewScheduleJob viewScheduleJob;
    @Autowired private EntityManager entityManager;

    @Test
    @Transactional
    void freeListingAdjustmentsAndSchedulesCatchUpOnReadAndJob() throws Exception {
        User owner = createUser("free-schedule-owner@example.test", User.Role.CLIENT);
        User admin = createUser("free-schedule-admin@example.test", User.Role.ADMIN);
        Long id = listings.saveAndFlush(testListing(owner.getId(), "published", null)).getId();
        String adminToken = "Bearer " + jwt.generateToken(admin);
        String ownerToken = "Bearer " + jwt.generateToken(owner);
        String path = "/api/admin/listings/" + id + "/view-schedule";

        // Deux visiteurs distincts : les vues d'un même visiteur sont comptées une fois toutes les 10 minutes.
        mvc.perform(get("/api/listings/{id}", id).with(visitor("198.51.100.1"))).andExpect(status().isOk());
        mvc.perform(get("/api/listings/{id}", id).with(visitor("198.51.100.2"))).andExpect(status().isOk());
        mvc.perform(post("/api/admin/listings/{id}/view-adjustments", id).header("Authorization", ownerToken)
            .contentType(MediaType.APPLICATION_JSON).content("{\"amount\":4}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/listings/{id}/view-adjustments", id).header("Authorization", adminToken)
            .contentType(MediaType.APPLICATION_JSON).content("{\"amount\":4}")).andExpect(status().isNoContent());
        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":22,\"durationHours\":1}")).andExpect(status().isNoContent());
        mvc.perform(get(path).header("Authorization", adminToken)).andExpect(status().isOk())
            .andExpect(jsonPath("$.schedule.amount").value(12));

        var schedule = scheduleRepository.findById(id).orElseThrow();
        schedule.setStartedAt(Instant.now().minusSeconds(7200));
        schedule.setEndsAt(Instant.now().minusSeconds(3600));
        scheduleRepository.saveAndFlush(schedule);
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(22));
        viewScheduleJob.advanceSchedules();
        mvc.perform(get("/api/admin/listings/{id}/stats", id).header("Authorization", adminToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.realViews").value(2))
            .andExpect(jsonPath("$.views").value(22)).andExpect(jsonPath("$.adjustment").value(16));
        mvc.perform(get(path).header("Authorization", adminToken)).andExpect(status().isOk())
            .andExpect(jsonPath("$.schedule.added").value(12));

        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":33,\"durationHours\":1}")).andExpect(status().isNoContent());
        schedule = scheduleRepository.findById(id).orElseThrow();
        schedule.setStartedAt(Instant.now().minusSeconds(7200));
        schedule.setEndsAt(Instant.now().minusSeconds(3600));
        scheduleRepository.saveAndFlush(schedule);
        viewScheduleJob.advanceSchedules();
        assertEquals(11, scheduleRepository.findById(id).orElseThrow().getAdded());
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(33));
        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":40,\"durationHours\":1}")).andExpect(status().isNoContent());
        schedule = scheduleRepository.findById(id).orElseThrow();
        schedule.setStartedAt(Instant.now().minusSeconds(7200));
        schedule.setEndsAt(Instant.now().minusSeconds(3600));
        scheduleRepository.saveAndFlush(schedule);
        mvc.perform(get(path).header("Authorization", adminToken)).andExpect(status().isOk())
            .andExpect(jsonPath("$.schedule.added").value(7));
        mvc.perform(get("/api/admin/listings/{id}/stats", id).header("Authorization", adminToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.views").value(40));
    }

    @Test
    @Transactional
    void adminCanAdjustAndScheduleListingWithoutSeller() throws Exception {
        User admin = createUser("orphan-views-admin@example.test", User.Role.ADMIN);
        Long id = listings.saveAndFlush(testListing(null, "published", null)).getId();
        String token = "Bearer " + jwt.generateToken(admin);

        mvc.perform(post("/api/admin/listings/{id}/view-adjustments", id).header("Authorization", token)
            .contentType(MediaType.APPLICATION_JSON).content("{\"amount\":4}")).andExpect(status().isNoContent());
        mvc.perform(put("/api/admin/listings/{id}/view-schedule", id).header("Authorization", token)
            .contentType(MediaType.APPLICATION_JSON).content("{\"target\":10,\"durationHours\":1}")).andExpect(status().isNoContent());
        mvc.perform(get("/api/admin/listings/{id}/view-schedule", id).header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.schedule.amount").value(6));
    }

    @Test
    @Transactional
    void replacingAndCancellingSchedulePreservesAccruedViews() throws Exception {
        User owner = createUser("replace-schedule-owner@example.test", User.Role.CLIENT);
        owner.setPremiumUntil(Instant.now().plusSeconds(3600));
        users.saveAndFlush(owner);
        User admin = createUser("replace-schedule-admin@example.test", User.Role.ADMIN);
        Long id = listings.saveAndFlush(testListing(owner.getId(), "published", null)).getId();
        String adminToken = "Bearer " + jwt.generateToken(admin);
        String path = "/api/admin/listings/" + id + "/view-schedule";

        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":10,\"durationHours\":2}")).andExpect(status().isNoContent());
        var schedule = scheduleRepository.findById(id).orElseThrow();
        Instant now = Instant.now();
        schedule.setStartedAt(now.minusSeconds(3600));
        schedule.setEndsAt(now.plusSeconds(3600));
        scheduleRepository.saveAndFlush(schedule);
        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":20,\"durationHours\":4}")).andExpect(status().isNoContent());
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get(path).header("Authorization", adminToken)).andExpect(status().isOk())
            .andExpect(jsonPath("$.schedule.target").value(20)).andExpect(jsonPath("$.schedule.amount").value(15))
            .andExpect(jsonPath("$.schedule.added").value(0));
        mvc.perform(delete(path).header("Authorization", adminToken)).andExpect(status().isNoContent());
        viewSchedules.advance(id, now.plusSeconds(86400));
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get("/api/admin/listings/{id}/stats", id).header("Authorization", adminToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.adjustment").value(5));
    }

    @Test
    @Transactional
    void scheduledViewsProgressOnceEvenWithRealViewsAndPremiumExpiration() throws Exception {
        User owner = createUser("schedule-owner@example.test", User.Role.CLIENT);
        owner.setPremiumUntil(Instant.now().plusSeconds(3600));
        users.saveAndFlush(owner);
        User admin = createUser("schedule-admin@example.test", User.Role.ADMIN);
        Listing listing = listings.saveAndFlush(testListing(owner.getId(), "published", null));
        Long id = listing.getId();
        String adminToken = "Bearer " + jwt.generateToken(admin);
        String ownerToken = "Bearer " + jwt.generateToken(owner);
        String path = "/api/admin/listings/" + id + "/view-schedule";

        mvc.perform(put(path).header("Authorization", ownerToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":10,\"durationHours\":2}")).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":10,\"durationHours\":0}")).andExpect(status().isBadRequest());
        mvc.perform(put(path).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON)
            .content("{\"target\":10,\"durationHours\":2}")).andExpect(status().isNoContent());
        Instant start = scheduleRepository.findById(id).orElseThrow().getStartedAt();

        owner.setPremiumUntil(Instant.now().minusSeconds(1));
        users.saveAndFlush(owner);
        mvc.perform(get("/api/listings/{id}", id)).andExpect(status().isOk());
        viewSchedules.advance(id, start.plusSeconds(3600));
        viewSchedules.advance(id, start.plusSeconds(3600));
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get("/api/admin/listings/{id}/stats", id).header("Authorization", adminToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.realViews").value(1))
            .andExpect(jsonPath("$.adjustment").value(5)).andExpect(jsonPath("$.views").value(8));

        viewSchedules.advance(id, scheduleRepository.findById(id).orElseThrow().getEndsAt());
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get(path).header("Authorization", adminToken)).andExpect(status().isOk())
            .andExpect(jsonPath("$.schedule.added").value(10));
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(13));
        mvc.perform(delete(path).header("Authorization", adminToken)).andExpect(status().isNoContent());
        viewSchedules.advance(id, start.plusSeconds(10800));
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get("/api/admin/listings/{id}/stats", id).header("Authorization", adminToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.views").value(13));
    }

    @Test
    @Transactional
    void anonymousListingVisitsAppearInSellerAndAdminStats() throws Exception {
        User owner = createUser("anonymous-views-owner@example.test", User.Role.CLIENT);
        User admin = createUser("anonymous-views-admin@example.test", User.Role.ADMIN);
        Listing listing = listings.saveAndFlush(testListing(owner.getId(), "published", null));

        // Deux visiteurs distincts : les vues d'un même visiteur sont comptées une fois toutes les 10 minutes.
        mvc.perform(get("/api/listings/{id}", listing.getId()).with(visitor("198.51.100.1"))).andExpect(status().isOk());
        mvc.perform(get("/api/listings/{id}", listing.getId()).with(visitor("198.51.100.2"))).andExpect(status().isOk());
        mvc.perform(get("/api/listings/{id}", listing.getId())
            .header("Authorization", "Bearer " + jwt.generateToken(owner))).andExpect(status().isOk());

        String ownerToken = "Bearer " + jwt.generateToken(owner);
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(6));
        mvc.perform(get("/api/admin/listings/{id}/stats", listing.getId())
            .header("Authorization", "Bearer " + jwt.generateToken(admin)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.realViews").value(2))
            .andExpect(jsonPath("$.viewMultiplier").value(3)).andExpect(jsonPath("$.views").value(6));
        owner.setPremiumUntil(Instant.now().plusSeconds(3600));
        users.saveAndFlush(owner);
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(2));
        owner.setPremiumUntil(Instant.now().minusSeconds(1));
        owner.setProUntil(Instant.now().plusSeconds(3600));
        users.saveAndFlush(owner);
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(2));
        owner.setProUntil(Instant.now().minusSeconds(1));
        users.saveAndFlush(owner);
        mvc.perform(get("/api/listings/mine/stats").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].views").value(6));
    }

    @Test
    @Transactional
    void legacyRenewalEndpointsCannotReenableExpiry() throws Exception {
        User owner = createUser("bulk-owner@example.test", User.Role.CLIENT);
        LocalDateTime now = LocalDateTime.now();
        Listing first = listings.save(testListing(owner.getId(), "published", now.minusDays(1)));
        String token = "Bearer " + jwt.generateToken(owner);
        mvc.perform(get("/api/listings/renew-all")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/listings/renew-all").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.expiredCount").value(0));
        mvc.perform(post("/api/listings/renew-all").header("Authorization", token))
            .andExpect(status().isGone());
        mvc.perform(post("/api/listings/{id}/renew", first.getId()).header("Authorization", token))
            .andExpect(status().isGone());
        assertEquals(now.minusDays(1), listings.findById(first.getId()).orElseThrow().getExpiresAt());
        assertEquals(0, listings.findById(first.getId()).orElseThrow().getRenewalCount());
    }

    private Listing testListing(Long sellerId, String status, LocalDateTime expiresAt) {
        return Listing.builder().title("Test").category("Moto").price(BigDecimal.TEN)
            .sellerId(sellerId).status(status).expiresAt(expiresAt)
            .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build();
    }

    @Test
    @Transactional
    void visitorMetricsUseAllRetainedVisitorsIncludingShortVisits() throws Exception {
        User admin = createUser("visitor-admin@example.test", User.Role.ADMIN);
        visits.saveAndFlush(new SiteVisit("visitor-old", null, "/catalog", null));
        Long oldest = jdbc.queryForObject("select id from site_visits where visitor_id = ?", Long.class, "visitor-old");
        jdbc.update("update site_visits set visited_at = ? where id = ?",
            LocalDate.now().minusDays(90).atStartOfDay(), oldest);
        visits.saveAndFlush(new SiteVisit("visitor-retained", null, "/catalog", null));
        Long retained = jdbc.queryForObject("select id from site_visits where visitor_id = ?", Long.class, "visitor-retained");
        jdbc.update("update site_visits set visited_at = ? where id = ?",
            LocalDate.now().minusDays(89).atStartOfDay(), retained);
        cleanup.purge();
        assertEquals(false, visits.existsById(oldest));
        assertEquals(true, visits.existsById(retained));

        for (int i = 0; i < 501; i++) {
            visits.save(new SiteVisit("visitor-active", null, "/catalog", null));
        }
        visits.save(new SiteVisit("visitor-active", admin.getId(), "/catalog", null));
        visits.save(new SiteVisit("visitor-guest", null, "/catalog", null));
        VisitorActivity measured = new VisitorActivity("visitor-active", null, LocalDate.now());
        measured.addSeconds(30, null);
        activity.save(measured);
        VisitorActivity anonymous = new VisitorActivity("visitor-guest", null, LocalDate.now());
        anonymous.addSeconds(42, null);
        activity.save(anonymous);
        VisitorActivity orphan = new VisitorActivity("deleted-visitor", null, LocalDate.now());
        orphan.addSeconds(600, null);
        activity.save(orphan);

        String token = "Bearer " + jwt.generateToken(admin);
        String from = LocalDate.now().minusDays(89).toString();
        String to = LocalDate.now().toString();
        mvc.perform(get("/api/admin/activity").param("from", from).param("to", to).header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.visitors").value(3))
            .andExpect(jsonPath("$.averageSecondsPerVisitor").value(24))
            .andExpect(jsonPath("$.anonymousVisitors.length()").value(1))
            .andExpect(jsonPath("$.anonymousVisitors[0].visitorId").value("visitor-guest"))
            .andExpect(jsonPath("$.anonymousVisitors[0].totalSeconds").value(42));
        mvc.perform(get("/api/admin/visitors/stats").param("days", "90").header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.periodUniqueVisitors").value(3))
            .andExpect(jsonPath("$.dailyData.length()").value(90))
            .andExpect(jsonPath("$.dailyData[89].visitorCount").value(2))
            .andExpect(jsonPath("$.dailyData[89].registeredVisitors").value(1))
            .andExpect(jsonPath("$.dailyData[89].anonymousVisitors").value(1));
        mvc.perform(get("/api/admin/activity").param("from", to).param("to", from).header("Authorization", token))
            .andExpect(status().isBadRequest());
    }

    @Test
    void subscriptionRequiresManualAdminActivation() throws Exception {
        User client = createUser("manual-premium@example.test", User.Role.CLIENT);
        mvc.perform(post("/api/subscriptions/subscribe")
            .header("Authorization", "Bearer " + jwt.generateToken(client))
            .contentType(MediaType.APPLICATION_JSON).content("{\"monthCount\":1}"))
            .andExpect(status().isForbidden());
        mvc.perform(get("/api/subscriptions/info").header("Authorization", "Bearer " + jwt.generateToken(client)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.isPremium").value(false));
        assertEquals(null, users.findById(client.getId()).orElseThrow().getPremiumUntil());
    }

    @Test
    @Transactional
    void subscriptionRemindersAreSentOncePerPlanAndExpiry() {
        User user = createUser("reminder@example.test", User.Role.CLIENT);
        user.setPremiumUntil(Instant.now().plus(1, ChronoUnit.DAYS));
        user.setProUntil(Instant.now().plus(2, ChronoUnit.DAYS));
        users.saveAndFlush(user);

        subscriptions.remindExpiringSubscriptions();
        subscriptions.remindExpiringSubscriptions();
        var first = notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        assertEquals(2, first.size());
        assertEquals(2, first.stream().filter(n -> n.getType() == Notification.NotificationType.SUBSCRIPTION_EXPIRING).count());

        user.setPremiumUntil(Instant.now().plus(2, ChronoUnit.DAYS));
        users.saveAndFlush(user);
        subscriptions.remindExpiringSubscriptions();
        assertEquals(3, notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
        user.setPremiumUntil(Instant.now().minusSeconds(1));
        user.setProUntil(Instant.now().plus(5, ChronoUnit.DAYS));
        users.saveAndFlush(user);
        subscriptions.remindExpiringSubscriptions();
        assertEquals(3, notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
    }

    @Test
    void subscriptionReminderMigrationPreservesExistingUsers() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:subscription_reminder_migration;MODE=PostgreSQL")) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE users (id BIGINT PRIMARY KEY)");
                statement.execute("INSERT INTO users (id) VALUES (1)");
            }
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/V23__subscription_reminders.sql")).populate(connection);
            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("SELECT premium_reminder_for, pro_reminder_for FROM users WHERE id = 1")) {
                result.next();
                assertEquals(null, result.getObject(1));
                assertEquals(null, result.getObject(2));
            }
        }
    }

    @Test
    void notificationsAreOnlyReadableAndMutableByTheirOwner() throws Exception {
        User owner = createUser("notification-owner@example.test", User.Role.CLIENT);
        User other = createUser("notification-other@example.test", User.Role.CLIENT);
        Notification item = notifications.createNotification(owner.getId(), Notification.NotificationType.SYSTEM_ANNOUNCEMENT,
            "Test", "Message", null, null, null);
        String ownerToken = "Bearer " + jwt.generateToken(owner);
        String otherToken = "Bearer " + jwt.generateToken(other);

        mvc.perform(get("/api/notifications").header("Authorization", ownerToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(item.getId()));
        mvc.perform(get("/api/notifications").header("Authorization", otherToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(patch("/api/notifications/" + item.getId() + "/read").header("Authorization", otherToken))
            .andExpect(status().isNotFound());
        assertEquals(false, notificationRepository.findById(item.getId()).orElseThrow().isRead());
        mvc.perform(patch("/api/notifications/" + item.getId() + "/read").header("Authorization", ownerToken))
            .andExpect(status().isNoContent());
        assertEquals(true, notificationRepository.findById(item.getId()).orElseThrow().isRead());
    }

    @Test
    void onlyAdminCanManagePremiumAndCertificationAndChangesPersist() throws Exception {
        User admin = createUser("premium-admin@example.test", User.Role.ADMIN);
        User client = createUser("premium-client@example.test", User.Role.CLIENT);
        String adminToken = "Bearer " + jwt.generateToken(admin);
        String clientToken = "Bearer " + jwt.generateToken(client);
        String premiumPath = "/api/admin/users/" + client.getId() + "/premium";
        String certificationPath = "/api/admin/users/" + client.getId() + "/certification";
        Instant expiry = Instant.now().plus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        String payload = "{\"active\":true,\"premiumUntil\":\"" + expiry + "\"}";

        mvc.perform(patch(premiumPath).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isUnauthorized());
        mvc.perform(patch(premiumPath).header("Authorization", clientToken).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isForbidden());
        mvc.perform(patch(certificationPath).header("Authorization", clientToken).contentType(MediaType.APPLICATION_JSON).content("{\"certified\":true}")).andExpect(status().isForbidden());
        mvc.perform(patch(premiumPath).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
        mvc.perform(patch(premiumPath).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isOk());
        mvc.perform(patch(certificationPath).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON).content("{\"certified\":true}")).andExpect(status().isOk());
        User persisted = users.findById(client.getId()).orElseThrow();
        assertEquals(expiry, persisted.getPremiumUntil());
        assertEquals(true, persisted.isSpeedshiftCertified());
        mvc.perform(patch(premiumPath).header("Authorization", adminToken).contentType(MediaType.APPLICATION_JSON).content("{\"active\":false,\"premiumUntil\":null}")).andExpect(status().isOk());
        assertEquals(null, users.findById(client.getId()).orElseThrow().getPremiumUntil());
        assertEquals(true, users.findById(client.getId()).orElseThrow().isSpeedshiftCertified());
    }

    @Test
    void migrationAddsDisabledFieldsToExistingAccounts() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:premium_migration;MODE=PostgreSQL")) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE users (id BIGINT PRIMARY KEY)");
                statement.execute("INSERT INTO users (id) VALUES (1)");
            }
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/V16__seller_premium_and_certification.sql")).populate(connection);
            try (var statement = connection.createStatement();
                 var result = statement.executeQuery("SELECT premium_until, speedshift_certified FROM users WHERE id = 1")) {
                result.next();
                assertEquals(null, result.getObject(1));
                assertEquals(false, result.getBoolean(2));
            }
        }
    }

    private User createUser(String email, User.Role role) {
        LocalDateTime now = LocalDateTime.now();
        return users.save(User.builder().email(email).password("unused").firstName("Test").lastName("User")
            .role(role).enabled(true).emailVerified(true).createdAt(now).updatedAt(now).build());
    }

    private static org.springframework.test.web.servlet.request.RequestPostProcessor visitor(String ip) {
        return request -> {
            request.setRemoteAddr(ip);
            return request;
        };
    }
}
