package com.speedshift.api.service;

import org.junit.jupiter.api.Test;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;

class WebPushCryptoTest {
    // Exemple officiel de la RFC 8291, annexe A.
    private static final String SERVER_PUBLIC = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    private static final String SERVER_PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
    private static final String BROWSER_PUBLIC = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";

    @Test
    void matchesTheOfficialExample() throws Exception {
        byte[] body = WebPushCrypto.encrypt("When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8),
            WebPushCrypto.decode(BROWSER_PUBLIC), WebPushCrypto.decode("BTBZMqHH6r4Tts7J_aSIgg"),
            WebPushCrypto.privateKey(WebPushCrypto.decode(SERVER_PRIVATE)), WebPushCrypto.decode(SERVER_PUBLIC),
            WebPushCrypto.decode("DGv6ra1nlYgDCS1FRnbzlw"));

        assertEquals("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_"
            + "yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
            Base64.getUrlEncoder().withoutPadding().encodeToString(body));
    }

    @Test
    void rejectsAPointOutsideTheCurve() {
        byte[] point = WebPushCrypto.decode(BROWSER_PUBLIC);
        point[64] ^= 1;
        assertThrows(GeneralSecurityException.class, () -> WebPushCrypto.publicKey(point));
    }

    @Test
    void isDisabledWithoutKeysOrWithMismatchedKeys() {
        assertFalse(new WebPushSender("", "", "https://speedshift.ma").enabled());
        assertFalse(new WebPushSender(BROWSER_PUBLIC, SERVER_PRIVATE, "https://speedshift.ma").enabled());
        assertNull(new WebPushSender("n'importe quoi", "xx", "https://speedshift.ma").publicKey());
    }

    @Test
    void tokenNamesThePushServiceAsPlainText() {
        WebPushSender sender = new WebPushSender(SERVER_PUBLIC, SERVER_PRIVATE, "https://speedshift.ma");
        assertTrue(sender.enabled());
        String[] parts = sender.token(URI.create("https://fcm.googleapis.com/fcm/send/abc")).split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertTrue(claims.contains("\"aud\":\"https://fcm.googleapis.com\""), claims);
        assertTrue(claims.contains("\"sub\":\"https://speedshift.ma\""), claims);
        assertEquals(64, Base64.getUrlDecoder().decode(parts[2]).length);
    }
}
