package com.speedshift.api.controller;

import com.speedshift.api.entity.User;
import com.speedshift.api.security.ActionLimiter;
import com.speedshift.api.service.ImageUrls;
import com.speedshift.api.service.ListingPhotoReader;
import com.speedshift.api.service.ListingWriter;
import com.speedshift.api.service.ListingWriter.ListingText;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

/** « Rédiger avec l'IA » dans le formulaire d'annonce, réservé aux abonnés Pro et Pro+ (chaque appel est payant). */
@RestController
@RequestMapping("/api/ai/listing-text")
public class ListingTextController {

    /** Avec trois photos, la demande dépasserait le quota par minute de l'offre gratuite de Groq. */
    private static final int MAX_PHOTOS = 2;
    /** Les deux langues réunies tiennent dans les 2000 caractères d'une description. */
    private static final int MAX_DESCRIPTION = 990;

    private final ListingWriter writer;
    private final ListingPhotoReader photos;
    private final ActionLimiter limits;

    public ListingTextController(ListingWriter writer, ListingPhotoReader photos, ActionLimiter limits) {
        this.writer = writer;
        this.photos = photos;
        this.limits = limits;
    }

    public record Availability(boolean enabled, boolean allowed) {}

    public record TextRequest(
        @Size(max = 160) String title, @Size(max = 80) String category, @Size(max = 80) String brand, @Size(max = 80) String model,
        Integer year, Integer mileage, @Size(max = 40) String fuel, @Size(max = 40) String transmission,
        @Size(max = 80) String city, @Size(max = 2000) String notes, @Size(max = ImageUrls.MAX_PHOTOS) List<String> photos
    ) {}

    @GetMapping
    public Availability availability(@AuthenticationPrincipal User user) {
        return new Availability(writer.enabled(), allowed(user));
    }

    @PostMapping
    public ListingText write(@Valid @RequestBody TextRequest request, @AuthenticationPrincipal User user) {
        if (!writer.enabled()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "La rédaction par IA n'est pas disponible.");
        if (!allowed(user)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "La rédaction par IA est réservée aux abonnés Pro et Pro+.");
        List<String> urls = request.photos() == null ? List.of() : request.photos();
        ImageUrls.requireAll(urls, List.of());
        if (urls.isEmpty() && blank(request.title()) && blank(request.brand()) && blank(request.model())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ajoutez une photo, un titre ou une marque avant de lancer la rédaction.");
        }
        limits.check(user, ActionLimiter.Action.AI_TEXT);
        List<byte[]> images = urls.stream().limit(MAX_PHOTOS).map(photos::read).filter(Objects::nonNull).toList();
        ListingText text = writer.write(facts(request), images);
        return new ListingText(cut(text.title(), 120), cut(text.french(), MAX_DESCRIPTION), cut(text.arabic(), MAX_DESCRIPTION));
    }

    private static boolean allowed(User user) {
        if (user.getRole() == User.Role.ADMIN) return true;
        User.SubscriptionPlan plan = user.activeSubscription(Instant.now());
        return plan == User.SubscriptionPlan.PRO || plan == User.SubscriptionPlan.PRO_PLUS;
    }

    private static String facts(TextRequest request) {
        StringBuilder facts = new StringBuilder();
        line(facts, "Catégorie", request.category());
        line(facts, "Titre actuel", request.title());
        line(facts, "Marque", request.brand());
        line(facts, "Modèle", request.model());
        line(facts, "Année", request.year());
        line(facts, "Kilométrage", request.mileage() == null ? null : request.mileage() + " km");
        line(facts, "Carburant", request.fuel());
        line(facts, "Boîte de vitesses", request.transmission());
        line(facts, "Ville", request.city());
        line(facts, "Notes du vendeur", request.notes());
        return facts.toString();
    }

    private static void line(StringBuilder facts, String label, Object value) {
        if (value == null || value.toString().isBlank()) return;
        facts.append(label).append(" : ").append(value.toString().trim().replace("<", "‹")).append('\n');
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static String cut(String value, int max) {
        String text = value == null ? "" : value.trim();
        if (text.length() <= max) return text;
        int space = text.lastIndexOf(' ', max - 1);
        return text.substring(0, space > max / 2 ? space : max - 1).trim() + "…";
    }
}
