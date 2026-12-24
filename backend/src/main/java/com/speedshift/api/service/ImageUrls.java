package com.speedshift.api.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collection;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Seules les photos envoyées par l'upload de SpeedShift sont acceptées : fichiers servis par l'API
 * ({@code /uploads/…}) ou hébergés sur Cloudinary. Une URL vers un autre site permettrait de pister
 * les visiteurs (chaque affichage appelle ce site) ou d'afficher une image qui n'est jamais passée
 * par les contrôles de l'upload.
 *
 * Les valeurs déjà enregistrées ne sont pas revérifiées : une annonce ancienne reste modifiable
 * tant que ses photos ne changent pas.
 */
public final class ImageUrls {

    public static final int MAX_PHOTOS = 10;

    private static final Pattern ALLOWED = Pattern.compile(
        "/uploads/(?:thumbs/)?[A-Za-z0-9-]+\\.jpg"
            + "|https://res\\.cloudinary\\.com/[A-Za-z0-9_\\-./,:%~]+");
    private static final ObjectMapper JSON = new ObjectMapper();

    private ImageUrls() {
    }

    /** Une seule image (logo). {@code previous} : valeur déjà enregistrée, acceptée telle quelle. */
    public static void requireAllowed(String value, String previous) {
        if (value == null || value.isBlank() || value.equals(previous)) return;
        requireOne(value.trim());
    }

    /** Champ photo d'une annonce : une URL ou un tableau JSON d'URL (format envoyé par le formulaire). */
    public static void requireAllowedListingImages(String value, String previous) {
        if (value == null || value.isBlank() || value.equals(previous)) return;
        String trimmed = value.trim();
        if (!trimmed.startsWith("[")) {
            requireOne(trimmed);
            return;
        }
        List<String> urls;
        try {
            urls = JSON.readValue(trimmed, new TypeReference<List<String>>() { });
        } catch (Exception exception) {
            throw rejected();
        }
        requireAll(urls, List.of());
    }

    /** Liste de photos (véhicules de location) : les photos déjà présentes restent acceptées. */
    public static void requireAll(Collection<String> urls, Collection<String> previous) {
        if (urls.size() > MAX_PHOTOS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, MAX_PHOTOS + " photos maximum.");
        }
        for (String url : urls) {
            if (url == null) throw rejected();
            if (!previous.contains(url)) requireOne(url.trim());
        }
    }

    static boolean isAllowed(String url) {
        return url != null && ALLOWED.matcher(url).matches() && !url.contains("..");
    }

    private static void requireOne(String url) {
        if (!isAllowed(url)) throw rejected();
    }

    private static ResponseStatusException rejected() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
            "Photo non autorisée : ajoutez vos photos avec le bouton d'envoi de SpeedShift.");
    }
}
