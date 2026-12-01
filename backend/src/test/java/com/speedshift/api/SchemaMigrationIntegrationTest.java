package com.speedshift.api;

import com.speedshift.api.entity.Notification;
import com.speedshift.api.entity.SiteVisit;
import com.speedshift.api.entity.VisitorActivity;
import com.speedshift.api.repository.NotificationRepository;
import com.speedshift.api.repository.SiteVisitRepository;
import com.speedshift.api.repository.VisitorActivityRepository;
import com.speedshift.api.service.VisitorAnalyticsService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDateTime;
import java.time.LocalDate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;

@EnabledIfEnvironmentVariable(named = "SPEEDSHIFT_SCHEMA_TEST_URL", matches = "jdbc:postgresql:.*")
@SpringBootTest(properties = {
    "spring.datasource.url=${SPEEDSHIFT_SCHEMA_TEST_URL}",
    "spring.datasource.username=postgres",
    "spring.datasource.password=${SPEEDSHIFT_SCHEMA_TEST_PASSWORD}",
    "spring.datasource.driver-class-name=org.postgresql.Driver",
    "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.PostgreSQLDialect"
})
@ActiveProfiles("test")
class SchemaMigrationIntegrationTest {
    @Autowired private NotificationRepository notifications;
    @Autowired private SiteVisitRepository visits;
    @Autowired private VisitorAnalyticsService visitorAnalytics;
    @Autowired private VisitorActivityRepository activity;

    @Test
    @Transactional
    void activityTotalExcludesVisitorsWithoutRetainedVisits() {
        LocalDate day = LocalDate.now();
        visits.save(new SiteVisit("retained-activity", null, "/catalog", null));
        VisitorActivity retained = new VisitorActivity("retained-activity", null, day);
        retained.addSeconds(30, null);
        activity.save(retained);
        VisitorActivity orphan = new VisitorActivity("orphan-activity", null, day);
        orphan.addSeconds(600, null);
        activity.save(orphan);
        assertEquals(30, activity.totalSecondsForVisitors(day, day, day.atStartOfDay(), day.plusDays(1).atStartOfDay()));
    }

    @Test
    void migratedSchemaSupportsApplicationStartup() {
        notifications.save(Notification.builder()
            .userId(1L)
            .type(Notification.NotificationType.SYSTEM_ANNOUNCEMENT)
            .title("Test")
            .message("Test")
            .createdAt(LocalDateTime.now())
            .build());

        assertEquals(1, notifications.countUnreadByUserId(1L));
        assertEquals(1, notifications.findRecentByUserId(1L, 10).size());
    }

    @Test
    void visitorStatsCountUniqueVisitorsForThirtyCalendarDays() {
        visits.save(new SiteVisit("visitor-one", null, "/catalog", null));
        visits.save(new SiteVisit("visitor-one", null, "/listing/1", null));
        var stats = visitorAnalytics.getVisitorStats(30);
        assertEquals(30, stats.dailyData().size());
        assertEquals(1, stats.periodUniqueVisitors());
        assertEquals(1, stats.dailyData().get(29).visitorCount());
    }
}
