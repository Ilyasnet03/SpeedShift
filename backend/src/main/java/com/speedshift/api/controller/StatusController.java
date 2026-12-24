package com.speedshift.api.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Point de contrôle pour la surveillance externe (UptimeRobot) : répond « SPEEDSHIFT_UP » seulement si l'API
 * ET la base de données répondent. Distinct de /api/health, utilisé par Render pour redémarrer le
 * service : une panne de la base ne doit pas faire redémarrer l'API en boucle.
 */
@RestController
public class StatusController {
    private final JdbcTemplate jdbc;

    public StatusController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/status")
    public ResponseEntity<String> status() {
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body("SPEEDSHIFT_UP");
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).cacheControl(CacheControl.noStore()).body("DATABASE_DOWN");
        }
    }
}
