package com.speedshift.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.entity.Conversation;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.EmailService;
import com.speedshift.api.service.JwtService;
import com.speedshift.api.service.ReferralService;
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
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Correctifs de l'audit de sécurité : chaque test reproduit l'abus et vérifie qu'il est bloqué. */
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:securityaudit;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityAuditIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
    @Autowired private ListingRepository listings;
    @Autowired private ConversationRepository conversations;
    @Autowired private ReferralService referrals;
    @Autowired private JwtService jwt;
    @Autowired private PasswordEncoder encoder;
    @MockitoBean private EmailService emailService;
    private final ObjectMapper json = new ObjectMapper();

    private static final String PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/speedshift/a.jpg";

    private User user(String prefix) {
        return users.save(User.builder()
            .email(prefix + "-" + UUID.randomUUID() + "@example.test")
            .password(encoder.encode("password123"))
            .firstName("Karim").lastName("Test").phone("+212612345678")
            .role(User.Role.CLIENT).enabled(true).emailVerified(true).twoFactorEnabled(false)
            .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now())
            .build());
    }

    private String bearer(User user) {
        return "Bearer " + jwt.generateToken(user);
    }

    private JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private ResultActions create(User seller, String title, String imageUrl) throws Exception {
        return mvc.perform(post("/api/listings").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"" + title + "\",\"category\":\"Voitures\",\"price\":90000,\"imageUrl\":\"" + imageUrl + "\"}"));
    }

    private long createOk(User seller, String title) throws Exception {
        return body(create(seller, title, PHOTO).andExpect(status().isOk())).get("id").asLong();
    }

    private ResultActions setStatus(User seller, long id, String value) throws Exception {
        return mvc.perform(patch("/api/listings/" + id + "/status").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"" + value + "\"}"));
    }

    // ---------- H1 : quota contourné par « Vendue → nouvelle annonce → Publiée » ----------

    @Test
    void soldListingCannotBeRepublishedWhenTheQuotaIsFull() throws Exception {
        User seller = user("quota");
        long first = createOk(seller, "Clio 1");
        createOk(seller, "Clio 2");
        createOk(seller, "Clio 3");
        create(seller, "Clio 4", PHOTO).andExpect(status().isForbidden());

        setStatus(seller, first, "SOLD").andExpect(status().isOk());
        createOk(seller, "Clio 4"); // la place libérée par la vente est réutilisée
        setStatus(seller, first, "PUBLISHED").andExpect(status().isForbidden());
        setStatus(seller, first, "RESERVED").andExpect(status().isForbidden());
        assertEquals(3, listings.countActiveBySeller(seller.getId()));
    }

    @Test
    void soldListingCanBeRepublishedWhenAPlaceIsFree() throws Exception {
        User seller = user("quota-free");
        long id = createOk(seller, "Golf");
        setStatus(seller, id, "SOLD").andExpect(status().isOk());
        setStatus(seller, id, "PUBLISHED").andExpect(status().isOk());
    }

    // ---------- M1 : publications simultanées ----------

    @Test
    void simultaneousPublicationsCannotExceedTheQuota() throws Exception {
        User seller = user("race");
        ExecutorService pool = Executors.newFixedThreadPool(6);
        try {
            java.util.List<Future<Integer>> results = new java.util.ArrayList<>();
            for (int i = 0; i < 6; i++) {
                int n = i;
                Callable<Integer> call = () -> create(seller, "Race " + n, PHOTO).andReturn().getResponse().getStatus();
                results.add(pool.submit(call));
            }
            int created = 0;
            for (Future<Integer> result : results) {
                if (result.get() == 200) created++;
            }
            assertEquals(3, created);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(3, listings.countActiveBySeller(seller.getId()));
    }

    // ---------- M2 : parrainage plafonné ----------

    @Test
    void referrerRewardsAreCapped() {
        User referrer = user("parrain");
        for (int i = 0; i < ReferralService.MAX_REWARDED_REFERRALS + 2; i++) {
            User referred = user("filleul" + i);
            referred.setReferredById(referrer.getId());
            users.save(referred);
            referrals.onListingPublished(referred);
            referrals.onListingPublished(referred); // une seconde annonce ne récompense pas deux fois
        }
        Instant premiumUntil = users.findById(referrer.getId()).orElseThrow().getPremiumUntil();
        long days = java.time.Duration.between(Instant.now(), premiumUntil).toDays();
        long expected = ReferralService.MAX_REWARDED_REFERRALS * ReferralService.REWARD_DAYS;
        assertTrue(days >= expected - 1 && days <= expected, "jours de Premium du parrain : " + days);
    }

    // ---------- M5 : photos hébergées ailleurs ----------

    @Test
    void listingPhotosMustComeFromTheUploadService() throws Exception {
        User seller = user("photos");
        create(seller, "Pixel espion", "https://tracker.example.com/p.gif").andExpect(status().isBadRequest());
        create(seller, "Javascript", "javascript:alert(1)").andExpect(status().isBadRequest());
        create(seller, "Remontée", "/uploads/../secret.jpg").andExpect(status().isBadRequest());
        create(seller, "Liste", "[\\\"" + PHOTO + "\\\",\\\"https://evil.example/x.jpg\\\"]").andExpect(status().isBadRequest());

        create(seller, "Local", "/uploads/0f8e-12ab.jpg").andExpect(status().isOk());
        create(seller, "Plusieurs", "[\\\"" + PHOTO + "\\\",\\\"/uploads/abc.jpg\\\"]").andExpect(status().isOk());
    }

    @Test
    void existingPhotosStayAcceptedWhenTheListingIsEdited() throws Exception {
        User seller = user("legacy");
        long id = createOk(seller, "Ancienne");
        Listing listing = listings.findById(id).orElseThrow();
        listing.setImageUrl("https://speedshift-api.onrender.com/uploads/old.jpg"); // ancienne adresse absolue
        listings.save(listing);
        mvc.perform(put("/api/listings/" + id).header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Ancienne modifiée\",\"category\":\"Voitures\",\"price\":85000,"
                    + "\"imageUrl\":\"https://speedshift-api.onrender.com/uploads/old.jpg\"}"))
            .andExpect(status().isOk());
    }

    // ---------- L2 : message sur une annonce non publique ----------

    @Test
    void conversationsCannotBeStartedOnDrafts() throws Exception {
        User seller = user("vendeur");
        User buyer = user("acheteur");
        long draft = body(mvc.perform(post("/api/listings/drafts").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Secret\"}")).andExpect(status().isOk())).get("id").asLong();
        mvc.perform(post("/api/listings/" + draft + "/conversations").header("Authorization", bearer(buyer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"Bonjour\"}"))
            .andExpect(status().isNotFound());

        long published = createOk(seller, "Visible");
        mvc.perform(post("/api/listings/" + published + "/conversations").header("Authorization", bearer(buyer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"Bonjour\"}"))
            .andExpect(status().isOk());
    }

    // ---------- L7 : avis sans échange ----------

    @Test
    void reviewRequiresAConversationWithTheSeller() throws Exception {
        User seller = user("note");
        User stranger = user("inconnu");
        String review = "{\"rating\":1,\"comment\":\"Arnaque\"}";
        mvc.perform(post("/api/sellers/" + seller.getId() + "/reviews").header("Authorization", bearer(stranger))
                .contentType(MediaType.APPLICATION_JSON).content(review))
            .andExpect(status().isForbidden());

        conversations.save(Conversation.builder().listingId(1L).buyerId(stranger.getId()).sellerId(seller.getId())
            .createdAt(LocalDateTime.now()).lastMessageAt(LocalDateTime.now()).build());
        mvc.perform(post("/api/sellers/" + seller.getId() + "/reviews").header("Authorization", bearer(stranger))
                .contentType(MediaType.APPLICATION_JSON).content("{\"rating\":4,\"comment\":\"Sérieux\"}"))
            .andExpect(status().isOk());
    }

    // ---------- M7 : sessions ----------

    @Test
    void loginNoLongerReturnsAnUnusedRefreshToken() throws Exception {
        User member = user("login");
        JsonNode response = body(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + member.getEmail() + "\",\"password\":\"password123\"}")).andExpect(status().isOk()));
        assertTrue(response.hasNonNull("token"));
        assertFalse(response.has("refreshToken"));
    }

    @Test
    void revokingSessionsSignsOutEveryDevice() throws Exception {
        User member = user("revoke");
        String phone = bearer(member);
        String laptop = bearer(member);
        mvc.perform(post("/api/profile/sessions/revoke").header("Authorization", phone)).andExpect(status().isNoContent());
        mvc.perform(get("/api/listings/mine").header("Authorization", phone)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/listings/mine").header("Authorization", laptop)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/profile/sessions/revoke")).andExpect(status().isUnauthorized());

        Thread.sleep(2100); // nouvelle connexion après la révocation (dates d'émission à la seconde près)
        mvc.perform(get("/api/listings/mine").header("Authorization", bearer(users.findById(member.getId()).orElseThrow())))
            .andExpect(status().isOk());
    }

    // ---------- L1 : casse des e-mails ----------

    @Test
    void emailIsMatchedWhateverItsCase() throws Exception {
        User member = user("casse");
        String upper = member.getEmail().toUpperCase(java.util.Locale.ROOT);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + upper + "\",\"password\":\"password123\"}"))
            .andExpect(status().isOk());

        // S'inscrire avec la même adresse en majuscules ne crée pas de second compte.
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"firstName\":\"A\",\"lastName\":\"B\",\"email\":\"" + upper + "\",\"phone\":\"0612345678\",\"password\":\"password123\"}"))
            .andExpect(status().isOk());
        assertEquals(1, users.findAllByEmailIgnoringCase(member.getEmail()).size());

        // Une nouvelle inscription est enregistrée en minuscules.
        String fresh = "Nouveau-" + UUID.randomUUID() + "@Example.TEST";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"firstName\":\"A\",\"lastName\":\"B\",\"email\":\"" + fresh + "\",\"phone\":\"0612345678\",\"password\":\"password123\"}"))
            .andExpect(status().isOk());
        assertEquals(fresh.toLowerCase(java.util.Locale.ROOT), users.findByEmail(fresh).orElseThrow().getEmail());
    }

    // ---------- M3 : vues dédoublonnées ----------

    @Test
    void reloadingAListingDoesNotInflateItsViews() throws Exception {
        User seller = user("vues");
        long id = createOk(seller, "Vues");
        for (int i = 0; i < 5; i++) {
            mvc.perform(get("/api/listings/" + id).header("User-Agent", "Test").with(request -> {
                request.setRemoteAddr("203.0.113.7");
                return request;
            })).andExpect(status().isOk());
        }
        assertEquals(1, listings.findById(id).orElseThrow().getViews());
    }
}
