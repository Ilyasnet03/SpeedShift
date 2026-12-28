package com.speedshift.api;

import com.speedshift.api.dto.ListingDtos.ListingPage;
import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingSearchRepository.Criteria;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.ListingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:searchtest;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ListingSearchIntegrationTest {
    @Autowired private ListingService service;
    @Autowired private ListingRepository listings;
    @Autowired private UserRepository users;
    @Autowired private MockMvc mvc;

    private User premium;
    private User expired;

    @BeforeEach
    void reset() {
        listings.deleteAll();
        users.deleteAll();
        premium = user("premium@example.test", Instant.now().plusSeconds(3600));
        expired = user("expired@example.test", Instant.now().minusSeconds(1));
    }

    @Test
    void onlyPublicStatusesAreListedWithPremiumFirstForEverySort() {
        // Annonce choisie par l'abonné Premium pour être boostée.
        Listing premiumOld = save(chosen(listing("Premium ancienne", premium.getId(), 2020, 900, 1, false, "published")));
        Listing regularNew = save(listing("Récente", expired.getId(), 2025, 100, 100, true, "published"));
        Listing unowned = save(listing("Sans vendeur", null, 2024, 500, 10, true, "reserved"));
        save(listing("Vendue", null, 2023, 50, 0, false, "SOLD"));
        save(listing("En attente", null, 2026, 10, 0, false, "pending"));
        save(listing("Archivée", null, 2026, 10, 0, false, "archived"));

        for (String sort : List.of("newest", "price_asc", "price_desc", "popular", "featured")) {
            ListingPage page = service.searchListings(Criteria.of(null, null, null, sort), 0, 24);
            assertEquals(4, page.totalElements(), sort);
            assertEquals(premiumOld.getId(), page.content().get(0).id(), sort);
            assertEquals(true, page.content().get(0).sellerPremium(), sort);
        }
        assertEquals(List.of("Premium ancienne", "Vendue", "Récente", "Sans vendeur"),
            titles(service.searchListings(Criteria.of(null, null, null, "price_asc"), 0, 24)));
        assertEquals(List.of("Premium ancienne", "Récente", "Sans vendeur", "Vendue"),
            titles(service.searchListings(Criteria.of(null, null, null, "newest"), 0, 24)));
        ListingResponse regular = service.searchListings(Criteria.of(null, null, null, "newest"), 0, 24).content().get(1);
        assertEquals(regularNew.getId(), regular.id());
        assertEquals(false, regular.sellerPremium());
        assertNull(regular.views());
        assertNull(regular.expiresAt());
    }

    @Test
    void listingsWithoutPriceComeLastInBothPriceSorts() {
        save(listing("Chère", null, 2020, 900, 0, false, "published"));
        Listing onRequest = listing("Sur demande", null, 2021, 1, 0, false, "published");
        onRequest.setPrice(null);
        save(onRequest);
        save(listing("Bon marché", null, 2022, 100, 0, false, "published"));
        assertEquals(List.of("Bon marché", "Chère", "Sur demande"),
            titles(service.searchListings(Criteria.of(null, null, null, "price_asc"), 0, 24)));
        assertEquals(List.of("Chère", "Bon marché", "Sur demande"),
            titles(service.searchListings(Criteria.of(null, null, null, "price_desc"), 0, 24)));
        // Un filtre de prix écarte les annonces sans prix.
        assertEquals(List.of("Bon marché", "Chère"), titles(service.searchListings(
            new Criteria(null, null, null, "price_asc", BigDecimal.ONE, null, null, null, null, null, null, null, null, false), 0, 24)));
    }

    @Test
    void individualBoostCountsAsPriority() {
        save(listing("Normale", null, 2025, 100, 0, false, "published"));
        Listing boosted = listing("Boostée", null, 2020, 100, 0, false, "published");
        boosted.setBoostedUntil(Instant.now().plusSeconds(3600));
        save(boosted);
        assertEquals("Boostée", titles(service.searchListings(Criteria.of(null, null, null, "newest"), 0, 24)).get(0));
    }

    @Test
    void paginatesWithoutDuplicatesOrGaps() {
        for (int i = 0; i < 7; i++) save(listing("Annonce " + i, null, 2020, 100, 0, false, "published"));
        ListingPage first = service.searchListings(Criteria.of(null, null, null, "price_asc"), 0, 3);
        ListingPage second = service.searchListings(Criteria.of(null, null, null, "price_asc"), 1, 3);
        ListingPage third = service.searchListings(Criteria.of(null, null, null, "price_asc"), 2, 3);
        assertEquals(7, first.totalElements());
        assertEquals(3, first.totalPages());
        assertEquals(List.of(3, 3, 1), List.of(first.content().size(), second.content().size(), third.content().size()));
        var all = new java.util.HashSet<Long>();
        for (ListingPage page : List.of(first, second, third)) page.content().forEach(item -> all.add(item.id()));
        assertEquals(7, all.size());
        assertEquals(60, service.searchListings(Criteria.of(null, null, null, "newest"), 0, 1000).size());
    }

    @Test
    void randomSortIsStablePerSeedAndPaginatesWithoutDuplicates() throws Exception {
        for (int i = 0; i < 20; i++) save(listing("Annonce " + i, null, 2020, 100 + i, 0, false, "published"));
        Listing boosted = listing("Boostée", null, 2020, 100, 0, false, "published");
        boosted.setBoostedUntil(Instant.now().plusSeconds(3600));
        save(boosted);

        List<Long> seed42 = new java.util.ArrayList<>();
        for (int page = 0; page < 3; page++) {
            service.searchListings(Criteria.of(null, null, null, "random:42"), page, 8).content().forEach(item -> seed42.add(item.id()));
        }
        assertEquals(21, seed42.size());
        assertEquals(21, new java.util.HashSet<>(seed42).size());
        // Les annonces boostées restent en tête, même mélangées.
        assertEquals(boosted.getId(), seed42.get(0));
        // Même graine, même ordre ; autre graine, autre ordre.
        assertEquals(ids(service.searchListings(Criteria.of(null, null, null, "random:42"), 0, 24)), seed42);
        assertNotEquals(ids(service.searchListings(Criteria.of(null, null, null, "random:7"), 0, 24)), seed42);
        // Le mélange ne suit ni l'ordre de création ni celui des prix.
        List<Long> byId = seed42.subList(1, 21).stream().sorted().toList();
        assertNotEquals(byId, seed42.subList(1, 21));
        assertNotEquals(seed42.subList(1, 21).stream().sorted(java.util.Comparator.reverseOrder()).toList(), seed42.subList(1, 21));
        // Par l'API : tri random + graine ; sans graine valide, l'appel reste valide.
        mvc.perform(get("/api/listings").param("sort", "random").param("seed", "42").param("size", "24"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].id").value(boosted.getId()))
            .andExpect(jsonPath("$.content[1].id").value(seed42.get(1)))
            .andExpect(jsonPath("$.totalElements").value(21));
        mvc.perform(get("/api/listings").param("sort", "random")).andExpect(status().isOk());
        mvc.perform(get("/api/listings").param("sort", "random").param("seed", "abc")).andExpect(status().isBadRequest());
    }

    private static List<Long> ids(ListingPage page) {
        return page.content().stream().map(ListingResponse::id).toList();
    }

    @Test
    void filtersAreAppliedByTheDatabase() {
        Listing match = listing("Yamaha MT-07", null, 2021, 75_000, 0, false, "published");
        match.setCity("Casablanca");
        match.setCategory("Motos");
        match.setMileage(12_000);
        match.setFuel("Essence");
        match.setTransmission("Manuelle");
        match.setDescription("Très propre, 100% d'origine");
        save(match);
        Listing other = listing("Dacia Logan", null, 2015, 60_000, 0, false, "published");
        other.setCity("Rabat");
        other.setCategory("Voitures");
        other.setMileage(150_000);
        other.setFuel("Diesel");
        save(other);

        assertEquals(List.of("Yamaha MT-07"), titles(service.searchListings(Criteria.of("motos", null, null, "newest"), 0, 24)));
        assertEquals(List.of("Yamaha MT-07"), titles(service.searchListings(Criteria.of(null, "casablanca", null, "newest"), 0, 24)));
        assertEquals(List.of("Yamaha MT-07"), titles(service.searchListings(Criteria.of(null, null, "mt-07", "newest"), 0, 24)));
        assertEquals(List.of("Yamaha MT-07"), titles(service.searchListings(Criteria.of(null, null, "100%", "newest"), 0, 24)));
        assertEquals(List.of(), titles(service.searchListings(Criteria.of(null, null, "_", "newest"), 0, 24)));
        assertEquals(List.of("Yamaha MT-07"), titles(service.searchListings(new Criteria(null, null, null, "newest",
            BigDecimal.valueOf(70_000), BigDecimal.valueOf(80_000), 2020, 2022, 20_000, "essence", "manuel", null, null, false), 0, 24)));
        assertEquals(List.of("Dacia Logan"), titles(service.searchListings(new Criteria(null, null, null, "newest",
            null, null, null, null, null, "Diesel", null, null, null, false), 0, 24)));
        assertEquals(List.of("Dacia Logan"), titles(service.searchListings(new Criteria(null, null, null, "newest",
            null, null, null, null, null, null, null, null, List.of(other.getId()), false), 0, 24)));
        assertEquals(0, service.searchListings(new Criteria(null, null, null, "newest",
            null, null, null, null, null, null, null, null, List.of(), false), 0, 24).totalElements());
    }

    @Test
    void featuredSortCountsAndShowsRecentListingsFirst() {
        Listing old = listing("Ancienne mise en avant", null, 2020, 100, 0, true, "published");
        save(old);
        Listing fresh = listing("Toute récente", null, 2020, 100, 0, false, "published");
        fresh.setCreatedAt(LocalDateTime.now().minusHours(1));
        save(fresh);
        ListingPage page = service.searchListings(Criteria.of(null, null, null, "featured"), 0, 24);
        assertEquals(List.of("Toute récente", "Ancienne mise en avant"), titles(page));
        assertEquals(1, page.recentCount());
    }

    @Test
    void homePageShowsHighlightedAndLatestPublicListings() {
        save(chosen(listing("Premium", premium.getId(), 2020, 900, 0, false, "published")));
        save(listing("Mise en avant", null, 2021, 100, 0, true, "published"));
        save(listing("Normale", null, 2025, 300, 0, false, "published"));
        save(listing("En attente", premium.getId(), 2026, 200, 0, true, "pending"));

        var home = service.getHomePage();
        assertEquals(List.of("Premium", "Mise en avant"), home.featured().stream().map(ListingResponse::title).toList());
        assertEquals(List.of("Premium", "Normale", "Mise en avant"), home.latest().stream().map(ListingResponse::title).toList());
        assertEquals(4, home.summary().listings());
        assertEquals("375.00 DH", home.summary().avgPrice());
    }

    @Test
    void endpointReturnsAPageAndRejectsTooManyIds() throws Exception {
        save(listing("Visible", null, 2020, 100, 0, false, "published"));
        mvc.perform(get("/api/listings").param("sort", "newest").param("size", "10"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].title").value("Visible"))
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.size").value(10));
        String ids = String.join(",", java.util.stream.IntStream.rangeClosed(1, 101).mapToObj(String::valueOf).toList());
        mvc.perform(get("/api/listings").param("ids", ids)).andExpect(status().isBadRequest());
    }

    private List<String> titles(ListingPage page) {
        return page.content().stream().map(ListingResponse::title).toList();
    }

    private Listing save(Listing listing) {
        return listings.save(listing);
    }

    private Listing chosen(Listing listing) {
        listing.setSubscriptionBoost(true);
        listing.setSubscriptionBoostedAt(Instant.now());
        return listing;
    }

    private Listing listing(String title, Long sellerId, int year, int price, int views, boolean featured, String status) {
        return Listing.builder().title(title).category("Motos").sellerId(sellerId).status(status).year(year)
            .createdAt(LocalDateTime.of(year, 1, 1, 0, 0)).updatedAt(LocalDateTime.now())
            .price(BigDecimal.valueOf(price)).views(views).featured(featured)
            .expiryReminderSent(false).verified(false).showPhone(true).build();
    }

    private User user(String email, Instant premiumUntil) {
        LocalDateTime now = LocalDateTime.now();
        return users.save(User.builder().email(email).password("unused").firstName("Test").lastName("User")
            .role(User.Role.CLIENT).enabled(true).emailVerified(true).premiumUntil(premiumUntil)
            .createdAt(now).updatedAt(now).build());
    }
}
