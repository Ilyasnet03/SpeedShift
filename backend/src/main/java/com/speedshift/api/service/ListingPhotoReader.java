package com.speedshift.api.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Lit une photo déjà envoyée sur SpeedShift (base de données ou Cloudinary), réduite et en JPEG.
 * Les adresses passent d'abord par {@link ImageUrls} : le serveur n'appelle jamais un autre site.
 */
@Component
public class ListingPhotoReader {

    private static final Logger log = LoggerFactory.getLogger(ListingPhotoReader.class);
    private static final int MAX_BYTES = 3 * 1024 * 1024;

    private final JdbcTemplate jdbc;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();

    public ListingPhotoReader(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Null si la photo est introuvable ou illisible : la rédaction continue avec les autres. */
    public byte[] read(String url) {
        if (!ImageUrls.isAllowed(url)) return null;
        if (url.startsWith("/uploads/")) {
            return jdbc.query("SELECT thumbnail FROM uploaded_images WHERE name = ?", (rs, i) -> rs.getBytes(1),
                url.substring(url.lastIndexOf('/') + 1)).stream().findFirst().orElse(null);
        }
        try {
            URI uri = URI.create(url.replaceFirst("/image/upload/", "/image/upload/c_limit,w_1024,h_1024,q_auto,f_jpg/"));
            HttpResponse<InputStream> response = http.send(
                HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8)).build(), HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream body = response.body()) {
                if (response.statusCode() != 200) return null;
                byte[] bytes = body.readNBytes(MAX_BYTES + 1);
                return bytes.length > MAX_BYTES ? null : bytes;
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return null;
        } catch (IOException | IllegalArgumentException exception) {
            log.warn("Photo illisible pour la rédaction par IA : {}", exception.toString());
            return null;
        }
    }
}
