package com.speedshift.api.service;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtSecretValidationTest {

    private static JwtService withSecret(String secret) {
        JwtService service = new JwtService();
        ReflectionTestUtils.setField(service, "secretKey", secret);
        return service;
    }

    @Test
    void refusesMissingSecret() {
        assertThrows(IllegalStateException.class, () -> withSecret("").validateSecret());
        assertThrows(IllegalStateException.class, () -> withSecret(null).validateSecret());
    }

    @Test
    void refusesLegacyPublicDefault() {
        assertThrows(IllegalStateException.class, () -> withSecret(JwtService.LEGACY_DEFAULT_SECRET).validateSecret());
    }

    @Test
    void refusesShortSecret() {
        assertThrows(IllegalStateException.class, () -> withSecret("trop-court").validateSecret());
    }

    @Test
    void acceptsStrongSecret() {
        assertDoesNotThrow(() -> withSecret("k3P9x2mQ7vL1rT8wZ4nB6yH0jF5sD2aG").validateSecret());
    }
}
