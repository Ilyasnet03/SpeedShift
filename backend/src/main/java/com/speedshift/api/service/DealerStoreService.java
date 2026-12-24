package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.entity.DealerStore;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.DealerStoreRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.text.Normalizer;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class DealerStoreService {
    public static final double PRO_PRICE = SubscriptionPlans.monthlyPrice(User.SubscriptionPlan.PRO);

    static final int SLUG_MIN = 3;
    static final int SLUG_MAX = 50;

    private final DealerStoreRepository stores;
    private final UserRepository users;
    private final ListingService listings;

    public DealerStoreService(DealerStoreRepository stores, UserRepository users, ListingService listings) {
        this.stores = stores;
        this.users = users;
        this.listings = listings;
    }

    public record StoreRequest(
        @NotBlank @Size(max = 120) String name,
        @Size(max = 1000) String logo,
        @NotBlank @Size(max = 50) String phone,
        @NotBlank @Size(max = 120) String city,
        @Size(max = 255) String address,
        @Size(max = 2000) String description,
        @Size(max = 80) String slug
    ) {}

    public record StoreResponse(Long id, Long ownerId, String name, String logo, String phone, String city,
        String address, String description, String slug) {}

    /** plan : PRO ou PRO_PLUS (niveau enregistré), listingLimit null = illimité. */
    public record ProStatus(boolean pro, Instant proUntil, double price, StoreResponse store,
        User.SubscriptionPlan plan, Integer listingLimit, long activeListings) {}

    public record PublicStore(StoreResponse store, boolean pro, List<ListingResponse> listings) {}

    /** Résultat de la vérification d'un lien : forme normalisée et disponibilité. */
    public record SlugCheck(String slug, boolean valid, boolean available) {}

    public ProStatus status(User user) {
        User current = users.findById(user.getId()).orElse(user);
        StoreResponse store = stores.findByOwnerId(current.getId()).map(this::toResponse).orElse(null);
        boolean pro = current.getProUntil() != null && current.getProUntil().isAfter(Instant.now());
        User.SubscriptionPlan plan = current.getProPlan() == User.SubscriptionPlan.PRO_PLUS ? User.SubscriptionPlan.PRO_PLUS : User.SubscriptionPlan.PRO;
        return new ProStatus(pro, current.getProUntil(), SubscriptionPlans.monthlyPrice(plan), store, plan,
            SubscriptionPlans.listingLimit(current, Instant.now()), listings.activeListingCount(current.getId()));
    }

    @Transactional
    public StoreResponse save(User user, StoreRequest request) {
        User current = users.findById(user.getId()).orElse(user);
        if (current.getProUntil() == null || !current.getProUntil().isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Un abonnement Pro actif est requis pour gérer une boutique.");
        }
        DealerStore store = stores.findByOwnerId(current.getId()).orElseGet(() -> {
            DealerStore created = new DealerStore();
            created.setOwner(current);
            return created;
        });
        store.setName(request.name().trim());
        ImageUrls.requireAllowed(request.logo(), store.getLogo());
        store.setLogo(request.logo());
        store.setPhone(request.phone().trim());
        store.setCity(request.city().trim());
        store.setAddress(request.address());
        store.setDescription(request.description());
        store.setSlug(resolveSlug(store, request.slug()));
        return toResponse(stores.save(store));
    }

    /** Vérifie un lien saisi par l'abonné (sa propre boutique n'est pas comptée comme « déjà pris »). */
    public SlugCheck checkSlug(User user, String value) {
        String slug = slugify(value);
        if (!isValidSlug(slug)) return new SlugCheck(slug, false, false);
        Long ownId = stores.findByOwnerId(user.getId()).map(DealerStore::getId).orElse(null);
        boolean taken = ownId == null ? stores.existsBySlug(slug) : stores.existsBySlugAndIdNot(slug, ownId);
        return new SlugCheck(slug, true, !taken);
    }

    /** Boutique publique par identifiant numérique (anciens liens) ou par slug. */
    public PublicStore publicStore(String key) {
        DealerStore store = find(key)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Boutique introuvable."));
        User owner = store.getOwner();
        boolean pro = owner.getProUntil() != null && owner.getProUntil().isAfter(Instant.now());
        return new PublicStore(toResponse(store), pro, listings.publicListingsBySeller(owner.getId()));
    }

    public Optional<DealerStore> find(String key) {
        if (key == null || key.isBlank()) return Optional.empty();
        String value = key.trim();
        if (value.chars().allMatch(Character::isDigit) && value.length() < 19) {
            return stores.findById(Long.parseLong(value));
        }
        return stores.findBySlug(value.toLowerCase(Locale.ROOT));
    }

    /** Donne un slug à chaque boutique qui n'en a pas encore (boutiques créées avant les liens propres). */
    @Transactional
    public int backfillSlugs() {
        List<DealerStore> missing = stores.findBySlugIsNull();
        for (DealerStore store : missing) {
            store.setSlug(uniqueSlug(slugify(store.getName()), store.getId()));
            stores.saveAndFlush(store);
        }
        return missing.size();
    }

    private String resolveSlug(DealerStore store, String requested) {
        if (requested != null && !requested.isBlank()) {
            String slug = slugify(requested);
            if (!isValidSlug(slug)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Le lien doit faire entre " + SLUG_MIN + " et " + SLUG_MAX + " caractères (lettres, chiffres, tirets) et contenir au moins une lettre.");
            }
            boolean taken = store.getId() == null ? stores.existsBySlug(slug) : stores.existsBySlugAndIdNot(slug, store.getId());
            if (taken) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce lien est déjà utilisé par une autre boutique.");
            }
            return slug;
        }
        if (store.getSlug() != null) return store.getSlug();
        return uniqueSlug(slugify(store.getName()), store.getId());
    }

    private String uniqueSlug(String base, Long ownId) {
        String root = isValidSlug(base) ? base : ("boutique-" + base).replaceAll("-+$", "");
        if (!isValidSlug(root)) root = "boutique";
        String candidate = root;
        for (int suffix = 2; ownId == null ? stores.existsBySlug(candidate) : stores.existsBySlugAndIdNot(candidate, ownId); suffix++) {
            String tail = "-" + suffix;
            candidate = trimDashes(root.substring(0, Math.min(root.length(), SLUG_MAX - tail.length()))) + tail;
        }
        return candidate;
    }

    /** « Garage Atlas – Fès » → « garage-atlas-fes ». */
    static String slugify(String value) {
        if (value == null) return "";
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        String slug = trimDashes(ascii.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-"));
        return slug.length() > SLUG_MAX ? trimDashes(slug.substring(0, SLUG_MAX)) : slug;
    }

    static boolean isValidSlug(String slug) {
        return slug != null && slug.length() >= SLUG_MIN && slug.length() <= SLUG_MAX
            && slug.matches("[a-z0-9]+(-[a-z0-9]+)*") && slug.matches(".*[a-z].*");
    }

    private static String trimDashes(String value) {
        return value.replaceAll("^-+|-+$", "");
    }

    private StoreResponse toResponse(DealerStore store) {
        return new StoreResponse(store.getId(), store.getOwner().getId(), store.getName(), store.getLogo(),
            store.getPhone(), store.getCity(), store.getAddress(), store.getDescription(), store.getSlug());
    }
}
