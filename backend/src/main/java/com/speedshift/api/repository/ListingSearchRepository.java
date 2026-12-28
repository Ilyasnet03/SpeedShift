package com.speedshift.api.repository;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * Recherche paginée des annonces publiques, entièrement exécutée par la base :
 * filtres, tri « vendeurs premium et boosts d'abord » puis tri choisi, et pagination.
 */
@Repository
public class ListingSearchRepository {

    public static final String RANDOM = "random";
    // Nombre premier juste au-dessus de 2^31 : calcul en BIGINT (H2 comme PostgreSQL) et x² < 2^63.
    private static final long SHUFFLE_MODULUS = 2_147_483_659L;

    public static final List<String> PUBLIC_STATUSES = List.of("published", "reserved", "sold");

    public record Criteria(
        String category,
        String city,
        String query,
        String sort,
        BigDecimal priceMin,
        BigDecimal priceMax,
        Integer yearMin,
        Integer yearMax,
        Integer mileageMax,
        String fuel,
        String transmission,
        String availability,
        Collection<Long> ids,
        boolean highlightedOnly
    ) {
        public static Criteria of(String category, String city, String query, String sort) {
            return new Criteria(category, city, query, sort, null, null, null, null, null, null, null, null, null, false);
        }
    }

    private final EntityManager entityManager;

    public ListingSearchRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public List<Listing> search(Criteria criteria, Instant now, int offset, int limit) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Listing> query = cb.createQuery(Listing.class);
        Root<Listing> listing = query.from(Listing.class);
        query.select(listing).where(predicates(cb, query, listing, criteria, now));
        query.orderBy(order(cb, query, listing, criteria.sort(), now));
        return entityManager.createQuery(query)
            .setFirstResult(offset)
            .setMaxResults(limit)
            .getResultList();
    }

    public long count(Criteria criteria, Instant now) {
        return count(criteria, now, null);
    }

    /** Nombre de résultats publiés depuis {@code createdAfter} (ou tous si null). */
    public long count(Criteria criteria, Instant now, LocalDateTime createdAfter) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Long> query = cb.createQuery(Long.class);
        Root<Listing> listing = query.from(Listing.class);
        List<Predicate> where = new ArrayList<>(List.of(predicates(cb, query, listing, criteria, now)));
        if (createdAfter != null) {
            where.add(cb.greaterThan(listing.<LocalDateTime>get("createdAt"), createdAfter));
        }
        query.select(cb.count(listing)).where(where.toArray(Predicate[]::new));
        return entityManager.createQuery(query).getSingleResult();
    }

    private Predicate[] predicates(CriteriaBuilder cb, CriteriaQuery<?> query, Root<Listing> listing, Criteria c, Instant now) {
        List<Predicate> where = new ArrayList<>();
        where.add(cb.lower(listing.<String>get("status")).in(PUBLIC_STATUSES));
        if (hasText(c.category())) {
            where.add(cb.equal(cb.lower(listing.<String>get("category")), lower(c.category())));
        }
        if (hasText(c.city())) {
            where.add(cb.equal(cb.lower(listing.<String>get("city")), lower(c.city())));
        }
        if (hasText(c.query())) {
            String pattern = "%" + escapeLike(lower(c.query())) + "%";
            where.add(cb.or(
                cb.like(cb.lower(listing.<String>get("title")), pattern, '\\'),
                cb.like(cb.lower(listing.<String>get("brand")), pattern, '\\'),
                cb.like(cb.lower(listing.<String>get("model")), pattern, '\\'),
                cb.like(cb.lower(listing.<String>get("description")), pattern, '\\')
            ));
        }
        if (c.priceMin() != null) where.add(cb.greaterThanOrEqualTo(listing.<BigDecimal>get("price"), c.priceMin()));
        if (c.priceMax() != null) where.add(cb.lessThanOrEqualTo(listing.<BigDecimal>get("price"), c.priceMax()));
        if (c.yearMin() != null) where.add(cb.greaterThanOrEqualTo(listing.<Integer>get("year"), c.yearMin()));
        if (c.yearMax() != null) where.add(cb.lessThanOrEqualTo(listing.<Integer>get("year"), c.yearMax()));
        if (c.mileageMax() != null) where.add(cb.lessThanOrEqualTo(listing.<Integer>get("mileage"), c.mileageMax()));
        // Comparaison sur les 4 premières lettres : « Diesel » / « diesel » / « Essence » / « Automatique »…
        if (hasText(c.fuel())) {
            where.add(cb.like(cb.lower(listing.<String>get("fuel")), escapeLike(prefix(c.fuel())) + "%", '\\'));
        }
        if (hasText(c.transmission())) {
            where.add(cb.like(cb.lower(listing.<String>get("transmission")), escapeLike(prefix(c.transmission())) + "%", '\\'));
        }
        if (hasText(c.availability())) where.add(cb.equal(listing.<String>get("availability"), c.availability().trim()));
        if (c.ids() != null) {
            where.add(c.ids().isEmpty() ? cb.disjunction() : listing.<Long>get("id").in(c.ids()));
        }
        if (c.highlightedOnly()) {
            where.add(cb.or(cb.isTrue(listing.<Boolean>get("featured")), highlighted(cb, query, listing, now)));
        }
        return where.toArray(Predicate[]::new);
    }

    /**
     * Vrai si l'annonce est mise en avant : boost payant à l'unité, annonce choisie par un abonné
     * Premium / Pro (dans son quota), ou annonce d'un abonné Pro+ (toutes ses annonces).
     */
    private Predicate highlighted(CriteriaBuilder cb, CriteriaQuery<?> query, Root<Listing> listing, Instant now) {
        Subquery<Long> subscribedSeller = query.subquery(Long.class);
        Root<User> user = subscribedSeller.from(User.class);
        subscribedSeller.select(user.<Long>get("id")).where(
            cb.equal(user.<Long>get("id"), listing.<Long>get("sellerId")),
            cb.or(cb.greaterThan(user.<Instant>get("premiumUntil"), now), cb.greaterThan(user.<Instant>get("proUntil"), now))
        );
        Subquery<Long> plusSeller = query.subquery(Long.class);
        Root<User> plus = plusSeller.from(User.class);
        plusSeller.select(plus.<Long>get("id")).where(
            cb.equal(plus.<Long>get("id"), listing.<Long>get("sellerId")),
            cb.greaterThan(plus.<Instant>get("proUntil"), now),
            cb.equal(plus.get("proPlan"), User.SubscriptionPlan.PRO_PLUS)
        );
        return cb.or(
            cb.greaterThan(listing.<Instant>get("boostedUntil"), now),
            cb.and(cb.isTrue(listing.<Boolean>get("subscriptionBoost")), cb.exists(subscribedSeller)),
            cb.exists(plusSeller)
        );
    }

    private List<Order> order(CriteriaBuilder cb, CriteriaQuery<?> query, Root<Listing> listing, String sort, Instant now) {
        List<Order> orders = new ArrayList<>();
        orders.add(cb.asc(rank(cb, highlighted(cb, query, listing, now))));
        // Une annonce « remontée en tête » est classée à la date de sa remontée.
        Expression<LocalDateTime> recency = cb.coalesce(listing.<LocalDateTime>get("bumpedAt"), listing.<LocalDateTime>get("createdAt"));
        if (sort != null && (sort.equals(RANDOM) || sort.startsWith(RANDOM + ":"))) {
            orders.add(cb.asc(shuffled(cb, listing, randomSeed(sort))));
            orders.add(cb.desc(listing.<Long>get("id")));
            return orders;
        }
        switch (sort == null ? "featured" : sort) {
            // Les annonces sans prix (« Prix sur demande ») passent après celles qui en ont un, dans les deux sens.
            case "price_asc" -> {
                orders.add(cb.asc(rank(cb, cb.isNotNull(listing.get("price")))));
                orders.add(cb.asc(listing.<BigDecimal>get("price")));
            }
            case "price_desc" -> {
                orders.add(cb.asc(rank(cb, cb.isNotNull(listing.get("price")))));
                orders.add(cb.desc(listing.<BigDecimal>get("price")));
            }
            case "newest" -> orders.add(cb.desc(recency));
            case "popular" -> orders.add(cb.desc(cb.coalesce(listing.<Integer>get("views"), 0)));
            default -> {
                // « À la une » : annonces de moins de 24 h, puis annonces mises en avant, puis les plus récentes.
                LocalDateTime dayAgo = LocalDateTime.ofInstant(now, java.time.ZoneId.systemDefault()).minusHours(24);
                orders.add(cb.asc(rank(cb, cb.greaterThan(recency, dayAgo))));
                orders.add(cb.asc(rank(cb, cb.isTrue(listing.<Boolean>get("featured")))));
                orders.add(cb.desc(recency));
            }
        }
        // Départage stable : une pagination sans ordre total peut répéter ou sauter des annonces.
        orders.add(cb.desc(listing.<Long>get("id")));
        return orders;
    }

    /**
     * Ordre mélangé mais reproductible, tiré de la graine du visiteur :
     * x = (id × a + b) mod p, puis y = (x² + c) mod p, puis (y × a + b) mod p, avec p premier ≈ 2^31.
     * L'étape au carré casse la régularité d'un simple décalage : l'ordre ne suit plus la date de création.
     * Même graine = même ordre d'une page à l'autre (ni doublon ni annonce sautée au défilement) ;
     * nouvelle graine = nouveau mélange. Calcul entier sous 2^63, identique sous PostgreSQL et H2.
     */
    private Expression<Long> shuffled(CriteriaBuilder cb, Root<Listing> listing, long seed) {
        long a = SHUFFLE_MODULUS / 3 + Math.floorMod(seed * 7919L, SHUFFLE_MODULUS / 3);
        long b = Math.floorMod(seed * 104_729L + 12_345L, SHUFFLE_MODULUS);
        long c = Math.floorMod(seed * 1_299_709L + 54_321L, SHUFFLE_MODULUS);
        Expression<Long> x = mod(cb, cb.sum(cb.prod(listing.<Long>get("id"), a), b));
        Expression<Long> y = mod(cb, cb.sum(cb.prod(x, x), c));
        return mod(cb, cb.sum(cb.prod(y, a), b));
    }

    private Expression<Long> mod(CriteriaBuilder cb, Expression<Long> value) {
        return cb.function("mod", Long.class, value, cb.literal(SHUFFLE_MODULUS));
    }

    /** Graine lue dans « random:12345 » ; sans graine valide, une graine du jour (ordre stable sur la journée). */
    static long randomSeed(String sort) {
        int colon = sort.indexOf(':');
        if (colon > 0) {
            try {
                return Math.floorMod(Long.parseLong(sort.substring(colon + 1).trim()), SHUFFLE_MODULUS);
            } catch (NumberFormatException ignored) {
                // graine invalide : on retombe sur la graine du jour
            }
        }
        return java.time.LocalDate.now().toEpochDay();
    }

    private Expression<Integer> rank(CriteriaBuilder cb, Predicate first) {
        return cb.<Integer>selectCase().when(first, 0).otherwise(1);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String lower(String value) {
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private static String prefix(String value) {
        String lowered = lower(value);
        return lowered.length() > 4 ? lowered.substring(0, 4) : lowered;
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
