package com.speedshift.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.EmailService;
import com.speedshift.api.service.JwtService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:securitydrafts;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityDraftsStoreIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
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

    private JsonNode body(org.springframework.test.web.servlet.ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    // ---------- Sécurité ----------

    @Test
    void verifyEmailNeverIssuesTokensForAnAlreadyVerifiedAccount() throws Exception {
        User victim = user("victim", User.Role.ADMIN);
        var result = mvc.perform(post("/api/auth/verify-email").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + victim.getEmail() + "\",\"code\":\"000000\"}"))
            .andExpect(status().isBadRequest());
        assertFalse(result.andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8).contains("token"));
    }

    @Test
    void refreshTokenCannotBeUsedAsAccessToken() throws Exception {
        User member = user("refresh", User.Role.CLIENT);
        mvc.perform(get("/api/listings/mine").header("Authorization", "Bearer " + jwt.generateRefreshToken(member)))
            .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/listings/mine").header("Authorization", bearer(member)))
            .andExpect(status().isOk());
    }

    @Test
    void passwordResetSignsOutExistingSessions() throws Exception {
        User member = user("reset", User.Role.CLIENT);
        String oldToken = bearer(member);
        mvc.perform(get("/api/listings/mine").header("Authorization", oldToken)).andExpect(status().isOk());
        Thread.sleep(1100); // les dates d'émission des jetons sont à la seconde près

        mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + member.getEmail() + "\"}")).andExpect(status().isNoContent());
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendPasswordResetCode(eq(member.getEmail()), any(), code.capture());
        mvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + member.getEmail() + "\",\"code\":\"" + code.getValue() + "\",\"password\":\"nouveauMotDePasse1\"}"))
            .andExpect(status().isNoContent());

        mvc.perform(get("/api/listings/mine").header("Authorization", oldToken)).andExpect(status().isUnauthorized());
        Thread.sleep(1100);
        mvc.perform(get("/api/listings/mine").header("Authorization", bearer(users.findById(member.getId()).orElseThrow())))
            .andExpect(status().isOk());
    }

    @Test
    void adminRoutesRefuseRegularUsers() throws Exception {
        User member = user("member", User.Role.CLIENT);
        mvc.perform(get("/api/admin/users").header("Authorization", bearer(member))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/boosts").header("Authorization", bearer(member))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());
    }

    @Test
    void unknownListingIsA404NotAServerError() throws Exception {
        mvc.perform(get("/api/listings/987654")).andExpect(status().isNotFound());
    }

    // ---------- Brouillons ----------

    @Test
    void draftsStayPrivateUntilPublished() throws Exception {
        User seller = user("seller", User.Role.CLIENT);
        User other = user("other", User.Role.CLIENT);

        JsonNode draft = body(mvc.perform(post("/api/listings/drafts").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Yam\",\"category\":\"Motos\",\"year\":20}"))
            .andExpect(status().isOk()));
        long id = draft.get("id").asLong();
        assertEquals("draft", draft.get("status").asText());

        // Invisible publiquement, même 404 qu'une annonce inexistante.
        mvc.perform(get("/api/listings/" + id)).andExpect(status().isNotFound());
        JsonNode search = body(mvc.perform(get("/api/listings").param("ids", String.valueOf(id))).andExpect(status().isOk()));
        assertEquals(0, search.get("content").size());
        mvc.perform(get("/api/public/share/listing/" + id)).andExpect(status().isOk());

        // Un autre compte ne peut ni le lire ni le modifier.
        mvc.perform(put("/api/listings/drafts/" + id).header("Authorization", bearer(other))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"pirate\"}")).andExpect(status().isNotFound());
        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(other))
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"x\",\"category\":\"Motos\",\"price\":1000,\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isNotFound());

        // Le propriétaire continue sa saisie et retrouve le brouillon dans « Mes annonces ».
        mvc.perform(put("/api/listings/drafts/" + id).header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Yamaha MT-07\",\"category\":\"Motos\",\"price\":65000,\"city\":\"Rabat\"}"))
            .andExpect(status().isOk());
        JsonNode mine = body(mvc.perform(get("/api/listings/mine").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertEquals("Yamaha MT-07", mine.get(0).get("title").asText());
        assertEquals("draft", mine.get(0).get("status").asText());

        // Les statuts En ligne / Réservée / Vendue ne s'appliquent pas à un brouillon.
        mvc.perform(patch("/api/listings/" + id + "/status").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"PUBLISHED\"}")).andExpect(status().isConflict());

        // Publication : règles complètes (photo obligatoire, titre obligatoire).
        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Yamaha MT-07\",\"category\":\"Motos\",\"price\":65000}"))
            .andExpect(status().isBadRequest());
        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"\",\"category\":\"Motos\",\"price\":65000,\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isBadRequest());
        JsonNode published = body(mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Yamaha MT-07\",\"category\":\"Motos\",\"price\":65000,\"city\":\"Rabat\",\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isOk()));
        assertEquals("published", published.get("status").asText());
        mvc.perform(get("/api/listings/" + id)).andExpect(status().isOk());

        // Une fois publiée, ce n'est plus un brouillon.
        mvc.perform(put("/api/listings/drafts/" + id).header("Authorization", bearer(seller))
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\"}")).andExpect(status().isConflict());
    }

    @Test
    void draftsDoNotCountTowardsTheListingQuota() throws Exception {
        User seller = user("quota", User.Role.CLIENT);
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/listings/drafts").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Brouillon " + i + "\"}")).andExpect(status().isOk());
        }
        JsonNode status = body(mvc.perform(get("/api/listings/mine").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertEquals(5, status.size());
        mvc.perform(post("/api/listings").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Clio\",\"category\":\"Voitures\",\"price\":90000,\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isOk());
    }

    @Test
    void priceIsOptionalButMustBePositiveWhenGiven() throws Exception {
        User seller = user("noprice", User.Role.CLIENT);
        JsonNode created = body(mvc.perform(post("/api/listings").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Clio\",\"category\":\"Voitures\",\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isOk()));
        assertTrue(created.get("price").isNull());
        mvc.perform(post("/api/listings").header("Authorization", bearer(seller)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Clio\",\"category\":\"Voitures\",\"price\":0,\"imageUrl\":\"https://res.cloudinary.com/x.jpg\"}"))
            .andExpect(status().isBadRequest());
    }

    // ---------- Liens de boutique ----------

    private User pro(String prefix) {
        User user = user(prefix, User.Role.CLIENT);
        user.setProUntil(Instant.now().plus(30, ChronoUnit.DAYS));
        user.setProPlan(User.SubscriptionPlan.PRO);
        return users.save(user);
    }

    @Test
    void storesGetACleanShareableLink() throws Exception {
        User owner = pro("garage");
        String store = "{\"name\":\"Garage Atlas – Fès\",\"phone\":\"+212612345678\",\"city\":\"Fès\",\"description\":\"Motos et quads révisés.\"}";
        JsonNode saved = body(mvc.perform(put("/api/pro/store").header("Authorization", bearer(owner))
            .contentType(MediaType.APPLICATION_JSON).content(store)).andExpect(status().isOk()));
        assertEquals("garage-atlas-fes", saved.get("slug").asText());
        long storeId = saved.get("id").asLong();

        assertEquals("Garage Atlas – Fès", body(mvc.perform(get("/api/public/stores/garage-atlas-fes")).andExpect(status().isOk()))
            .get("store").get("name").asText());
        mvc.perform(get("/api/public/stores/" + storeId)).andExpect(status().isOk());
        mvc.perform(get("/api/public/stores/inconnue")).andExpect(status().isNotFound());

        // Même nom pour un autre garage : suffixe automatique ; lien déjà pris refusé.
        User rival = pro("rival");
        assertEquals("garage-atlas-fes-2", body(mvc.perform(put("/api/pro/store").header("Authorization", bearer(rival))
            .contentType(MediaType.APPLICATION_JSON).content(store)).andExpect(status().isOk())).get("slug").asText());
        mvc.perform(put("/api/pro/store").header("Authorization", bearer(rival)).contentType(MediaType.APPLICATION_JSON)
            .content(store.replace("}", ",\"slug\":\"garage-atlas-fes\"}"))).andExpect(status().isConflict());
        mvc.perform(put("/api/pro/store").header("Authorization", bearer(rival)).contentType(MediaType.APPLICATION_JSON)
            .content(store.replace("}", ",\"slug\":\"12\"}"))).andExpect(status().isBadRequest());

        JsonNode taken = body(mvc.perform(get("/api/pro/store/slug-check").param("value", "Garage Atlas Fès").header("Authorization", bearer(rival))));
        assertEquals("garage-atlas-fes", taken.get("slug").asText());
        assertFalse(taken.get("available").asBoolean());
        JsonNode own = body(mvc.perform(get("/api/pro/store/slug-check").param("value", "garage-atlas-fes").header("Authorization", bearer(owner))));
        assertTrue(own.get("available").asBoolean());

        // Le propriétaire choisit un lien personnalisé ; l'aperçu de partage pointe dessus.
        mvc.perform(put("/api/pro/store").header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
            .content(store.replace("}", ",\"slug\":\"Atlas Motors\"}"))).andExpect(status().isOk());
        String share = mvc.perform(get("/api/public/share/store/atlas-motors")).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(share.contains("/boutique/atlas-motors"));
        assertTrue(share.contains("og:title"));
        assertTrue(share.contains("Motos et quads"));
    }

    // ---------- Cycle de vie des brouillons : rappel 24 h, suppression 5 jours ----------

    @Autowired private com.speedshift.api.repository.ListingRepository listingRepo;
    @Autowired private com.speedshift.api.repository.NotificationRepository notificationRepo;
    @Autowired private com.speedshift.api.service.DraftCleanupService draftCleanup;

    private long newDraft(User seller, String content) throws Exception {
        return body(mvc.perform(post("/api/listings/drafts").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content(content))
            .andExpect(status().isOk())).get("id").asLong();
    }

    private void ageDraft(long id, LocalDateTime updatedAt) {
        var listing = listingRepo.findById(id).orElseThrow();
        listing.setUpdatedAt(updatedAt);
        listingRepo.save(listing);
    }

    private long reminders(User user) {
        return notificationRepo.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
            .filter(n -> n.getType() == com.speedshift.api.entity.Notification.NotificationType.DRAFT_REMINDER).count();
    }

    @Test
    void idleDraftGetsOneReminderThenIsDeletedAfterFiveDays() throws Exception {
        User seller = user("idle", User.Role.CLIENT);
        long id = newDraft(seller, "{\"title\":\"Honda CBR\",\"category\":\"Motos\"}");
        long empty = newDraft(seller, "{\"category\":\"Motos\"}");
        LocalDateTime now = LocalDateTime.now();

        // Date de suppression annoncée sur l'annonce : 5 jours après la dernière modification.
        JsonNode mine = body(mvc.perform(get("/api/listings/mine").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertTrue(mine.get(0).hasNonNull("expiresAt"));

        // Moins de 24 h : pas de rappel.
        draftCleanup.remindIdleDrafts(now);
        assertEquals(0, reminders(seller));

        // Après 24 h : un seul rappel, pas pour le brouillon vide, pas de doublon à l'heure suivante.
        ageDraft(id, now.minusHours(25));
        ageDraft(empty, now.minusHours(25));
        draftCleanup.remindIdleDrafts(now);
        draftCleanup.remindIdleDrafts(now.plusHours(1));
        assertEquals(1, reminders(seller));
        var reminder = notificationRepo.findByUserIdOrderByCreatedAtDesc(seller.getId()).get(0);
        assertEquals("/sell?draft=" + id, reminder.getLink());
        assertTrue(reminder.getMessage().contains("Honda CBR"));

        // Repris puis abandonné à nouveau : nouveau rappel 24 h plus tard.
        mvc.perform(put("/api/listings/drafts/" + id).header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Honda CBR 650R\",\"category\":\"Motos\"}"))
            .andExpect(status().isOk());
        ageDraft(id, now.minusHours(30));
        draftCleanup.remindIdleDrafts(now);
        assertEquals(2, reminders(seller));

        // 4 jours : rien n'est supprimé. Plus de 5 jours : brouillons et rappels supprimés.
        ageDraft(id, now.minusDays(4));
        assertEquals(0, draftCleanup.deleteStaleDrafts(now));
        ageDraft(id, now.minusDays(5).minusMinutes(1));
        ageDraft(empty, now.minusDays(6));
        assertEquals(2, draftCleanup.deleteStaleDrafts(now));
        assertTrue(listingRepo.findById(id).isEmpty());
        assertTrue(listingRepo.findById(empty).isEmpty());
        assertEquals(0, reminders(seller));
    }

    @Test
    void publishedListingsAreNeverRemindedNorDeleted() throws Exception {
        User seller = user("published", User.Role.CLIENT);
        long id = newDraft(seller, "{\"title\":\"Quad\",\"category\":\"Motos\"}");
        ageDraft(id, LocalDateTime.now().minusHours(25));
        draftCleanup.remindIdleDrafts(LocalDateTime.now());
        assertEquals(1, reminders(seller));

        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Quad Yamaha\",\"category\":\"Motos\",\"price\":45000,\"imageUrl\":\"https://res.cloudinary.com/demo/q.jpg\",\"city\":\"Fès\"}"))
            .andExpect(status().isOk());
        assertEquals(0, reminders(seller), "le rappel disparaît une fois l'annonce publiée");

        ageDraft(id, LocalDateTime.now().minusDays(30));
        draftCleanup.remindIdleDrafts(LocalDateTime.now());
        draftCleanup.deleteStaleDrafts(LocalDateTime.now());
        assertTrue(listingRepo.findById(id).isPresent());
        assertEquals(0, reminders(seller));
    }

    @Test
    void statusEndpointIsPublicAndChecksTheDatabase() throws Exception {
        var response = mvc.perform(get("/api/status")).andExpect(status().isOk()).andReturn().getResponse();
        assertEquals("SPEEDSHIFT_UP", response.getContentAsString());
        assertTrue(String.valueOf(response.getHeader("Cache-Control")).contains("no-store"));
    }

    @Test
    void paidPromotionIsRefusedOnListingsAlreadyBoostedBySubscription() throws Exception {
        User seller = user("proplus", User.Role.CLIENT);
        long id = newDraft(seller, "{\"title\":\"KTM Duke\",\"category\":\"Motos\"}");
        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"KTM Duke 390\",\"category\":\"Motos\",\"price\":52000,\"imageUrl\":\"https://res.cloudinary.com/demo/k.jpg\"}"))
            .andExpect(status().isOk());

        // Sans abonnement : la demande de boost et d'option est acceptée.
        mvc.perform(post("/api/listings/" + id + "/boost-request").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"days\":7}"))
            .andExpect(status().isNoContent());

        // Pro+ : toutes ses annonces sont boostées, toute promotion payante est refusée.
        seller.setProUntil(Instant.now().plus(30, ChronoUnit.DAYS));
        seller.setProPlan(User.SubscriptionPlan.PRO_PLUS);
        users.save(seller);
        mvc.perform(post("/api/listings/" + id + "/boost-request").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"days\":7}"))
            .andExpect(status().isConflict());
        mvc.perform(post("/api/listings/" + id + "/option-request").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"option\":\"URGENT\"}"))
            .andExpect(status().isConflict());
    }

    @Test
    void sellerCanArchiveAndRestoreButNotUndoModeration() throws Exception {
        User seller = user("archive", User.Role.CLIENT);
        User stranger = user("stranger", User.Role.CLIENT);
        User admin = user("archive-admin", User.Role.ADMIN);
        long id = newDraft(seller, "{\"title\":\"Jet-ski\",\"category\":\"Motos\"}");
        mvc.perform(post("/api/listings/drafts/" + id + "/publish").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Jet-ski Sea-Doo\",\"category\":\"Motos\",\"price\":90000,\"imageUrl\":\"https://res.cloudinary.com/demo/j.jpg\"}"))
            .andExpect(status().isOk());
        mvc.perform(patch("/api/listings/" + id + "/status").header("Authorization", bearer(seller))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"RESERVED\"}"))
            .andExpect(status().isOk());

        mvc.perform(post("/api/listings/" + id + "/archive").header("Authorization", bearer(stranger))).andExpect(status().isForbidden());
        mvc.perform(post("/api/listings/" + id + "/archive")).andExpect(status().isUnauthorized());

        JsonNode archived = body(mvc.perform(post("/api/listings/" + id + "/archive").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertEquals("archived", archived.get("status").asText());
        assertEquals("reserved", archived.get("archivedFrom").asText());
        mvc.perform(get("/api/listings/" + id)).andExpect(status().isNotFound());
        mvc.perform(post("/api/listings/" + id + "/archive").header("Authorization", bearer(seller))).andExpect(status().isConflict());
        JsonNode mine = body(mvc.perform(get("/api/listings/mine").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertEquals("archived", mine.get(0).get("status").asText(), "l'annonce archivée reste visible par son vendeur");

        JsonNode restored = body(mvc.perform(post("/api/listings/" + id + "/unarchive").header("Authorization", bearer(seller))).andExpect(status().isOk()));
        assertEquals("reserved", restored.get("status").asText(), "le statut d'avant l'archivage revient");
        assertTrue(restored.get("archivedFrom").isNull());
        mvc.perform(get("/api/listings/" + id)).andExpect(status().isOk());

        // Archivage de modération : le vendeur ne peut pas l'annuler.
        mvc.perform(patch("/api/admin/listings/" + id + "/status").header("Authorization", bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"ARCHIVED\"}"))
            .andExpect(status().isOk());
        mvc.perform(post("/api/listings/" + id + "/unarchive").header("Authorization", bearer(seller))).andExpect(status().isConflict());
        mvc.perform(get("/api/listings/" + id)).andExpect(status().isNotFound());
    }
}
