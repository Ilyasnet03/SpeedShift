package com.speedshift.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.speedshift.api.service.ListingWriter.Language;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Vérifie la requête envoyée et la lecture de la réponse, avec un faux serveur Groq local. */
class ListingWriterTest {
    private static final Set<Language> ALL = EnumSet.allOf(Language.class);
    private final ObjectMapper json = new ObjectMapper();
    private HttpServer server;
    private ListingWriter writer;
    private volatile JsonNode request;
    private volatile String key;
    private volatile String path;
    private volatile int status = 200;
    /** Panne du premier modèle seulement : code HTTP, ou -1 pour ne jamais répondre. */
    private volatile int firstModel = 200;
    private volatile boolean frenchInsteadOfArabic;
    private volatile boolean darijaMissing;
    private volatile String stopReason = "stop";

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            request = json.readTree(exchange.getRequestBody());
            key = exchange.getRequestHeaders().getFirst("Authorization");
            path = exchange.getRequestURI().toString();
            if (firstModel != 200 && "photos".equals(request.path("model").asText())) {
                if (firstModel > 0) {
                    exchange.sendResponseHeaders(firstModel, -1);
                    exchange.close();
                }
                return;
            }
            boolean french = frenchInsteadOfArabic && "photos".equals(request.path("model").asText());
            String text = json.writeValueAsString(Map.of("title", "Yamaha R1 2021", "french", "Moto bleue.", "arabicTitle", "ياماها R1",
                "arabic", french ? "Moto bleue." : "دراجة زرقاء.", "darija", french || darijaMissing ? "" : "موطور زرق ديال Yamaha.", "priceMin", 90000, "priceMax", 110000));
            byte[] body = (status == 200
                ? json.writeValueAsString(Map.of("choices", List.of(Map.of("finish_reason", stopReason, "message", Map.of("content", text)))))
                : "{\"error\":{\"code\":400,\"message\":\"non\"}}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        writer = new ListingWriter("test", "photos", "texte", Duration.ofSeconds(2), "http://127.0.0.1:" + server.getAddress().getPort());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void sendsPhotosAndSchemaThenReadsTheText() {
        var text = writer.write("Marque : Yamaha", List.of(new byte[]{1, 2, 3}), ALL);
        assertEquals("Yamaha R1 2021", text.title());
        assertEquals("دراجة زرقاء.", text.arabic());
        assertEquals("موطور زرق ديال Yamaha.", text.darija());
        assertEquals(90000, text.priceMin());
        assertEquals(List.of("title", "french", "arabicTitle", "arabic", "darija", "priceMin", "priceMax"), fields());
        assertEquals("/v1/chat/completions", path);
        assertEquals("Bearer test", key);
        assertEquals("photos", request.path("model").asText());
        assertTrue(request.at("/messages/1/content/0/text").asText().contains("Marque : Yamaha"));
        assertEquals("data:image/jpeg;base64,AQID", request.at("/messages/1/content/1/image_url/url").asText());
        assertTrue(request.at("/response_format/json_schema/strict").asBoolean());
        assertTrue(request.at("/response_format/json_schema/schema/properties").has("french"));
    }

    @Test
    void unusableAnswersBecomeAClearError() {
        stopReason = "length";
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> writer.write("x", List.of(), ALL)).getStatusCode().value());
        stopReason = "stop";
        status = 400;
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> writer.write("x", List.of(), ALL)).getStatusCode().value());
        status = 429;
        assertEquals(503, assertThrows(ResponseStatusException.class, () -> writer.write("x", List.of(), ALL)).getStatusCode().value());
    }

    @Test
    void slowOrBusyModelIsReplacedByTheTextModel() {
        for (int failure : new int[]{-1, 413, 429, 498, 503, 404}) {
            firstModel = failure;
            assertEquals("Yamaha R1 2021", writer.write("Marque : Yamaha", List.of(new byte[]{1}), ALL).title());
            assertEquals("texte", request.path("model").asText());
            assertEquals(1, request.at("/messages/1/content").size(), "Le modèle de secours ne lit pas les photos");
        }
    }

    @Test
    void textModelIsNotUsedWhenOnlyPhotosDescribeTheListing() {
        firstModel = 429;
        assertEquals(503, assertThrows(ResponseStatusException.class,
            () -> writer.write("Ville : Rabat", List.of(new byte[]{1}), ALL)).getStatusCode().value());
        assertEquals("photos", request.path("model").asText());
    }

    @Test
    void frenchInsteadOfArabicIsTranslatedOrRemoved() {
        frenchInsteadOfArabic = true;
        var text = writer.write("Marque : Yamaha", List.of(new byte[]{1}), ALL);
        assertEquals("دراجة زرقاء.", text.arabic());
        assertEquals("موطور زرق ديال Yamaha.", text.darija());
        assertTrue(request.at("/messages/1/content/0/text").asText().contains("Moto bleue."));

        frenchInsteadOfArabic = false;
        darijaMissing = true;
        text = writer.write("Marque : Yamaha", List.of(), ALL);
        assertEquals("دراجة زرقاء.", text.arabic());
        assertEquals("", text.darija());
    }

    @Test
    void asksOnlyForTheChosenLanguages() {
        writer.write("Marque : Yamaha", List.of(), Set.of(Language.FR));
        assertEquals(List.of("title", "french", "priceMin", "priceMax"), fields());
        writer.write("Marque : Yamaha", List.of(), Set.of(Language.DARIJA));
        assertEquals(List.of("arabicTitle", "darija", "priceMin", "priceMax"), fields());
    }

    private List<String> fields() {
        List<String> names = new java.util.ArrayList<>();
        request.at("/response_format/json_schema/schema/properties").fieldNames().forEachRemaining(names::add);
        return names;
    }

    @Test
    void disabledWithoutKey() {
        assertFalse(new ListingWriter(" ", "photos", "texte", Duration.ofSeconds(2), "http://127.0.0.1:1").enabled());
    }
}
