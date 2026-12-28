package com.speedshift.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.PushSubscription;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.PushSubscriptionRepository;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.JwtService;
import com.speedshift.api.service.WebPushSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:push;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=YEAR,DAY",
    "spring.flyway.enabled=false",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MessagePushIntegrationTest {
    private static final String KEY = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    private static final String AUTH = "BTBZMqHH6r4Tts7J_aSIgg";

    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
    @Autowired private ListingRepository listings;
    @Autowired private PushSubscriptionRepository subscriptions;
    @Autowired private JwtService jwt;
    @MockitoBean private WebPushSender sender;
    private final ObjectMapper json = new ObjectMapper();
    private User buyer;
    private User seller;
    private Listing listing;

    @BeforeEach
    void setUp() throws Exception {
        when(sender.enabled()).thenReturn(true);
        when(sender.publicKey()).thenReturn(KEY);
        when(sender.send(any(), any(), any(), any(), any())).thenReturn(true);
        buyer = user("Karim");
        seller = user("Salma");
        listing = listings.save(Listing.builder().title("Yamaha R1").category("Motos").countryCode("MA").price(BigDecimal.TEN)
            .status("published").sellerId(seller.getId()).verified(false).sellerRating(BigDecimal.ZERO).views(0).featured(false)
            .expiryReminderSent(false).showPhone(true).createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
    }

    private User user(String name) {
        return users.save(User.builder().email(UUID.randomUUID() + "@example.test").password("x").firstName(name).lastName("Test")
            .phone("+212612345678").role(User.Role.CLIENT).enabled(true).emailVerified(true).twoFactorEnabled(false)
            .createdAt(LocalDateTime.now()).updatedAt(LocalDateTime.now()).build());
    }

    private ResultActions call(String path, User user, String body) throws Exception {
        return mvc.perform(post(path).header("Authorization", "Bearer " + jwt.generateToken(user))
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions subscribe(User user, String endpoint, String lang) throws Exception {
        return call("/api/push/subscribe", user, "{\"endpoint\":\"" + endpoint + "\",\"p256dh\":\"" + KEY + "\",\"auth\":\"" + AUTH + "\",\"lang\":\"" + lang + "\"}");
    }

    private String endpoint() {
        return "https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID();
    }

    private void write(User from, String text) throws Exception {
        call("/api/listings/" + listing.getId() + "/conversations", from, "{\"body\":\"" + text + "\"}").andExpect(status().is2xxSuccessful());
    }

    @Test
    void notifiesOnlyTheRecipientInTheirLanguage() throws Exception {
        String target = endpoint();
        subscribe(seller, target, "en").andExpect(status().isNoContent());
        subscribe(buyer, endpoint(), "fr").andExpect(status().isNoContent());

        write(buyer, "Toujours disponible ?");

        ArgumentCaptor<byte[]> payload = ArgumentCaptor.forClass(byte[].class);
        verify(sender, timeout(3000)).send(eq(target), eq(KEY), eq(AUTH), payload.capture(), startsWith("conversation-"));
        JsonNode sent = json.readTree(payload.getValue());
        assertEquals("New message from Karim T.", sent.get("title").asText());
        assertEquals("Toujours disponible ?", sent.get("body").asText());
        assertEquals("/messages/" + sent.get("conversationId").asLong(), sent.get("url").asText());
        verify(sender, after(300).times(1)).send(any(), any(), any(), any(), any());
    }

    @Test
    void forgetsExpiredSubscriptions() throws Exception {
        String target = endpoint();
        subscribe(seller, target, "fr").andExpect(status().isNoContent());
        when(sender.send(any(), any(), any(), any(), any())).thenReturn(false);

        write(buyer, "Bonjour");

        for (int i = 0; i < 60 && subscriptions.findByEndpoint(target).isPresent(); i++) Thread.sleep(50);
        assertTrue(subscriptions.findByEndpoint(target).isEmpty());
    }

    @Test
    void stopsAfterSessionsAreRevokedOrTheAccountIsDisabled() throws Exception {
        subscribe(seller, endpoint(), "fr").andExpect(status().isNoContent());
        seller.setTokensValidAfter(Instant.now().plusSeconds(1));
        users.save(seller);
        write(buyer, "Bonjour");
        seller.setTokensValidAfter(null);
        seller.setEnabled(false);
        users.save(seller);
        write(buyer, "Encore moi");
        verify(sender, after(400).never()).send(any(), any(), any(), any(), any());
    }

    @Test
    void aBrowserFollowsTheLastAccountThatUsedIt() throws Exception {
        String shared = endpoint();
        subscribe(buyer, shared, "fr").andExpect(status().isNoContent());
        subscribe(seller, shared, "fr").andExpect(status().isNoContent());
        assertEquals(seller.getId(), subscriptions.findByEndpoint(shared).orElseThrow().getUserId());

        // L'ancien compte ne peut plus retirer l'abonnement du nouveau.
        String body = "{\"endpoint\":\"" + shared + "\"}";
        call("/api/push/unsubscribe", buyer, body).andExpect(status().isNoContent());
        assertTrue(subscriptions.findByEndpoint(shared).isPresent());
        call("/api/push/unsubscribe", seller, body).andExpect(status().isNoContent());
        assertTrue(subscriptions.findByEndpoint(shared).isEmpty());
    }

    @Test
    void keepsTheTenMostRecentDevices() throws Exception {
        String first = endpoint();
        subscribe(seller, first, "fr").andExpect(status().isNoContent());
        for (int i = 0; i < 10; i++) subscribe(seller, endpoint(), "fr").andExpect(status().isNoContent());
        List<PushSubscription> devices = subscriptions.findByUserIdOrderByUpdatedAtDesc(seller.getId());
        assertEquals(10, devices.size());
        assertTrue(devices.stream().noneMatch(device -> device.getEndpoint().equals(first)));
    }

    @Test
    void rejectsUnknownServersAndAnonymousCallers() throws Exception {
        for (String bad : List.of("https://example.com/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x",
            "https://fcm.googleapis.com@127.0.0.1/x", "https://evilpush.apple.com.example.com/x")) {
            subscribe(seller, bad, "fr").andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/push/subscribe").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/public/push/key")).andExpect(status().isOk());
    }
}
