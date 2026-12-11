package com.speedshift.api;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.sql.DriverManager;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ListingRenewalMigrationTest {
    @Test
    void viewAdjustmentMigrationDefaultsExistingAndNewListingsToZero() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:view_adjustment_migration;MODE=PostgreSQL")) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE listings (id BIGINT PRIMARY KEY)");
                statement.execute("INSERT INTO listings (id) VALUES (1)");
            }
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/V24__listing_view_adjustments.sql")).populate(connection);
            try (var statement = connection.createStatement()) {
                statement.execute("INSERT INTO listings (id) VALUES (2)");
                try (var result = statement.executeQuery("SELECT view_adjustment FROM listings ORDER BY id")) {
                    result.next();
                    assertEquals(0, result.getLong(1));
                    result.next();
                    assertEquals(0, result.getLong(1));
                }
                assertThrows(SQLException.class, () -> statement.execute("INSERT INTO listings (id, view_adjustment) VALUES (3, NULL)"));
            }
        }
    }

    @Test
    void migrationInitializesExistingAndNewListings() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:renewal_migration;MODE=PostgreSQL")) {
            try (var statement = connection.createStatement()) {
                statement.execute("CREATE TABLE listings (id BIGINT PRIMARY KEY)");
                statement.execute("INSERT INTO listings (id) VALUES (1)");
            }
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/V19__listing_renewal_count.sql")).populate(connection);
            try (var statement = connection.createStatement()) {
                statement.execute("INSERT INTO listings (id) VALUES (2)");
                try (var result = statement.executeQuery("SELECT renewal_count FROM listings ORDER BY id")) {
                    result.next();
                    assertEquals(0, result.getInt(1));
                    result.next();
                    assertEquals(0, result.getInt(1));
                }
                assertThrows(SQLException.class, () -> statement.execute("INSERT INTO listings (id, renewal_count) VALUES (3, NULL)"));
            }
        }
    }
}
