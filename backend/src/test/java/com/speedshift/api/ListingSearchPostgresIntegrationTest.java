package com.speedshift.api;

import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Mêmes scénarios que {@link ListingSearchIntegrationTest}, sur PostgreSQL avec le schéma Flyway réel.
 * Lancer avec SPEEDSHIFT_SCHEMA_TEST_URL=jdbc:postgresql://… et SPEEDSHIFT_SCHEMA_TEST_PASSWORD.
 */
@EnabledIfEnvironmentVariable(named = "SPEEDSHIFT_SCHEMA_TEST_URL", matches = "jdbc:postgresql:.*")
@SpringBootTest(properties = {
    "spring.datasource.url=${SPEEDSHIFT_SCHEMA_TEST_URL}",
    "spring.datasource.username=postgres",
    "spring.datasource.password=${SPEEDSHIFT_SCHEMA_TEST_PASSWORD}",
    "spring.datasource.driver-class-name=org.postgresql.Driver",
    "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.PostgreSQLDialect"
})
class ListingSearchPostgresIntegrationTest extends ListingSearchIntegrationTest {
}
