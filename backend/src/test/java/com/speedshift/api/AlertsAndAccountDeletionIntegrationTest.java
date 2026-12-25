package com.speedshift.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.entity.Notification;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.FavoriteRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.NotificationRepository;
import com.speedshift.api.repository.SavedSearchRepository;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.EmailService;
import com.speedshift.api.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:alerts;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AlertsAndAccountDeletionIntegrationTest {
    private static final String PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/speedshift/r1.jpg";

    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
    @Autowired private ListingRepository listings;
    @Autowired private FavoriteRepository favorites;
    @Autowired private SavedSearchRepository savedSearches;
    @Autowired private NotificationRepository notifications;
    @Autowired private JwtService jwt;
    @Autowired private PasswordEncoder encoder;
    @MockitoBean private EmailService emailService;
    private final ObjectMapper json = new ObjectMapper();

    private User user(String prefix, User.Role role) {
        return users.save(User.builder()
            .email(prefix + "-" + UUID.randomUUID() + "@example.test")
            .password(encoder.encode("password123"))
            .firstName("Karim").lastName("Test").phone("+212612345678")
            .role(role).enabled(true).emailVerified(true).twoFactorEnabled(false)
            .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now())
            .build());
    }

    private String bearer(User user) {
        return "Bearer " + jwt.generateToken(user);
    }

    private JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private long publish(User seller, String title, String category, String city, int price) throws Exception {
        String content = "{\"title\":\"" + title + "\",\"category\":\"" + category + "\",\"city\":\"" + city
            + "\",\"price\":" + price + ",\"imageUrl\":\"" + PHOTO + "\"}";
        return body(mvc.perform(post("/api/listings").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content(content)).andExpect(status().isOk())).get("id").asLong();
    }

    private void updatePrice(User seller, long id, String title, int price) throws Exception {
        mvc.perform(put("/api/listings/" + id).header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"" + title + "\",\"category\":\"Motos\",\"city\":\"Casablanca\",\"price\":" + price + "}"))
            .andExpect(status().isOk());
    }

    private List<Notification> notificationsOf(User user, Notification.NotificationType type) {
        return notifications.findByUserIdOrderByCreatedAtDesc(user.getId()).stream().filter(n -> n.getType() == type).toList();
    }

    // ---------- Alertes de recherche ----------

    @Test
    void savedSearchNotifiesMatchingNewListingsOnlyOnce() throws Exception {
        User buyer = user("buyer", User.Role.CLIENT);
        User seller = user("seller", User.Role.CLIENT);

        mvc.perform(post("/api/saved-searches").header("Authorization", bearer(buyer)).contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isBadRequest());
        String alert = "{\"category\":\"Motos\",\"city\":\"casablanca\",\"query\":\"yamaha r1\",\"priceMax\":90000}";
        mvc.perform(post("/api/saved-searches").header("Authorization", bearer(buyer)).contentType(MediaType.APPLICATION_JSON).content(alert))
            .andExpect(status().isCreated());
        // La même alerte n'est pas dupliquée.
        mvc.perform(post("/api/saved-searches").header("Authorization", bearer(buyer)).contentType(MediaType.APPLICATION_JSON).content(alert))
            .andExpect(status().isCreated());
        assertEquals(1, body(mvc.perform(get("/api/saved-searches").header("Authorization", bearer(buyer)))).size());

        User seller2 = user("seller2", User.Role.CLIENT);
        long match = publish(seller, "Yamaha YZF-R1 2019", "Motos", "Casablanca", 85000);
        publish(seller, "Yamaha YZF-R1 2020", "Motos", "Rabat", 85000);           // autre ville
        publish(seller2, "Yamaha YZF-R1 2021", "Motos", "Casablanca", 120000);    // trop cher
        publish(seller2, "Kawasaki Ninja", "Motos", "Casablanca", 60000);         // autres mots-clés

        List<Notification> received = notificationsOf(buyer, Notification.NotificationType.SAVED_SEARCH_MATCH);
        assertEquals(1, received.size());
        assertEquals(match, received.get(0).getRelatedListingId());
        assertEquals("/listing/" + match, received.get(0).getLink());
        assertTrue(notificationsOf(seller, Notification.NotificationType.SAVED_SEARCH_MATCH).isEmpty());
    }

    @Test
    void sellerIsNotAlertedForTheirOwnListingAndSearchesAreOwnerScoped() throws Exception {
        User seller = user("own", User.Role.CLIENT);
        User other = user("other", User.Role.CLIENT);
        long searchId = body(mvc.perform(post("/api/saved-searches").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"category\":\"Quads\"}")).andExpect(status().isCreated())).get("id").asLong();
        publish(seller, "Yamaha Raptor 700", "Quads", "Agadir", 70000);
        assertTrue(notificationsOf(seller, Notification.NotificationType.SAVED_SEARCH_MATCH).isEmpty());

        mvc.perform(delete("/api/saved-searches/" + searchId).header("Authorization", bearer(other))).andExpect(status().isNotFound());
        mvc.perform(delete("/api/saved-searches/" + searchId).header("Authorization", bearer(seller))).andExpect(status().isNoContent());
        mvc.perform(get("/api/saved-searches")).andExpect(status().isUnauthorized());
    }

    // ---------- Favoris et baisses de prix ----------

    @Test
    void favoritesSyncAndPriceDropNotifiesFollowers() throws Exception {
        User buyer = user("fan", User.Role.CLIENT);
        User seller = user("vendor", User.Role.CLIENT);
        long id = publish(seller, "Yamaha R1", "Motos", "Casablanca", 150000);

        JsonNode synced = body(mvc.perform(post("/api/favorites/sync").header("Authorization", bearer(buyer))
            .contentType(MediaType.APPLICATION_JSON).content("{\"ids\":[" + id + ", 999999]}")).andExpect(status().isOk()));
        assertEquals(1, synced.get("ids").size());
        assertEquals(id, synced.get("ids").get(0).asLong());

        updatePrice(seller, id, "Yamaha R1", 140000);
        List<Notification> drops = notificationsOf(buyer, Notification.NotificationType.PRICE_DROP);
        assertEquals(1, drops.size());
        assertTrue(drops.get(0).getMessage().contains("150 000 DH → 140 000 DH"), drops.get(0).getMessage());
        JsonNode detail = body(mvc.perform(get("/api/listings/" + id)).andExpect(status().isOk()));
        assertEquals(150000, detail.get("previousPrice").asInt());

        // Une deuxième baisse garde le prix d'origine barré.
        updatePrice(seller, id, "Yamaha R1", 135000);
        assertEquals(150000, body(mvc.perform(get("/api/listings/" + id))).get("previousPrice").asInt());

        // Remonter au-dessus du prix d'origine efface la baisse ; une hausse ne prévient personne.
        updatePrice(seller, id, "Yamaha R1", 155000);
        assertTrue(body(mvc.perform(get("/api/listings/" + id))).get("previousPrice").isNull());
        assertEquals(2, notificationsOf(buyer, Notification.NotificationType.PRICE_DROP).size());

        JsonNode afterRemove = body(mvc.perform(delete("/api/favorites/" + id).header("Authorization", bearer(buyer))).andExpect(status().isOk()));
        assertEquals(0, afterRemove.get("ids").size());
    }

    @Test
    void cannotFavoriteAnUnpublishedListing() throws Exception {
        User seller = user("drafter", User.Role.CLIENT);
        long draft = body(mvc.perform(post("/api/listings/drafts").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Brouillon\",\"category\":\"Motos\"}"))).get("id").asLong();
        mvc.perform(put("/api/favorites/" + draft).header("Authorization", bearer(user("curious", User.Role.CLIENT))))
            .andExpect(status().isNotFound());
    }

    // ---------- Aperçu de partage ----------

    @Test
    void sharePreviewUsesALightLandscapeImageAndShowsThePriceDrop() throws Exception {
        User seller = user("share", User.Role.CLIENT);
        long id = publish(seller, "Yamaha R1", "Motos", "Casablanca", 150000);
        updatePrice(seller, id, "Yamaha R1", 140000);
        String html = mvc.perform(get("/api/public/share/listing/" + id)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(html.contains("/image/upload/c_fill,g_auto,w_1200,h_630,q_auto:good,f_jpg/v1/speedshift/r1.jpg"), html);
        assertTrue(html.contains("og:image:width"));
        assertTrue(html.contains("Yamaha R1 &ndash; 140 000 DH"), html);
        assertTrue(html.contains("Prix en baisse : 150 000 DH &rarr; 140 000 DH"), html);
        assertTrue(html.contains("product:price:currency"));
    }

    // ---------- Suppression de compte ----------

    @Test
    void userDeletesTheirAccountAndEverythingTheyOwn() throws Exception {
        User seller = user("leaving", User.Role.CLIENT);
        User buyer = user("stays", User.Role.CLIENT);
        long own = publish(seller, "Quad Raptor", "Quads", "Agadir", 50000);
        long others = publish(buyer, "Jet ski FX", "Jet Skis", "Tanger", 90000);
        mvc.perform(put("/api/favorites/" + others).header("Authorization", bearer(seller))).andExpect(status().isOk());
        mvc.perform(put("/api/favorites/" + own).header("Authorization", bearer(buyer))).andExpect(status().isOk());
        mvc.perform(post("/api/saved-searches").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
            .content("{\"category\":\"Motos\"}")).andExpect(status().isCreated());

        mvc.perform(delete("/api/profile").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"password\":\"wrong-password\"}"))
            .andExpect(status().isBadRequest());
        assertTrue(users.existsById(seller.getId()));

        mvc.perform(delete("/api/profile").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"password\":\"password123\"}"))
            .andExpect(status().isNoContent());

        assertFalse(users.existsById(seller.getId()));
        assertTrue(listings.findById(own).isEmpty(), "ses annonces ne doivent pas rester en ligne");
        assertTrue(listings.findById(others).isPresent());
        assertEquals(0, favorites.countByUserId(seller.getId()));
        assertTrue(favorites.findUserIdsByListingId(own).isEmpty());
        assertEquals(0, savedSearches.countByUserId(seller.getId()));
        verify(emailService, timeout(2000)).sendAccountDeleted(eq(seller.getEmail()), eq("Karim"));

        // L'ancien jeton ne donne plus accès à rien.
        mvc.perform(get("/api/profile").header("Authorization", bearer(seller)))
            .andExpect(result -> assertTrue(result.getResponse().getStatus() >= 400));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + seller.getEmail() + "\",\"password\":\"password123\"}"))
            .andExpect(result -> assertTrue(result.getResponse().getStatus() >= 400));
    }

    @Test
    void lastAdministratorCannotDeleteTheirAccount() throws Exception {
        users.findAll().stream().filter(u -> u.getRole() == User.Role.ADMIN).forEach(u -> { u.setEnabled(false); users.save(u); });
        User admin = user("admin", User.Role.ADMIN);
        mvc.perform(delete("/api/profile").header("Authorization", bearer(admin)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"password\":\"password123\"}"))
            .andExpect(status().isConflict());
        assertTrue(users.existsById(admin.getId()));
    }

    @Test
    void accountDeletionRequiresAuthentication() throws Exception {
        mvc.perform(delete("/api/profile").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"x\"}"))
            .andExpect(status().isUnauthorized());
    }
}
