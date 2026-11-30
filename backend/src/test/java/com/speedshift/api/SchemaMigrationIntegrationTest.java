package com.speedshift.api;

import com.speedshift.api.entity.Notification;
import com.speedshift.api.repository.NotificationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDateTime;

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
}
