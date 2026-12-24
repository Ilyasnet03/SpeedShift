package com.speedshift.api.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ImageUrlsTest {

    @Test
    void acceptsOnlyUploadedImages() {
        assertTrue(ImageUrls.isAllowed("/uploads/0f8e-12ab.jpg"));
        assertTrue(ImageUrls.isAllowed("/uploads/thumbs/0f8e-12ab.jpg"));
        assertTrue(ImageUrls.isAllowed("https://res.cloudinary.com/demo/image/upload/c_limit,w_640/v1/speedshift/a.jpg"));

        assertFalse(ImageUrls.isAllowed("https://tracker.example.com/p.gif"));
        assertFalse(ImageUrls.isAllowed("https://res.cloudinary.com.evil.example/a.jpg"));
        assertFalse(ImageUrls.isAllowed("http://res.cloudinary.com/a.jpg"));
        assertFalse(ImageUrls.isAllowed("javascript:alert(1)"));
        assertFalse(ImageUrls.isAllowed("data:image/svg+xml;base64,PHN2Zz4="));
        assertFalse(ImageUrls.isAllowed("/uploads/../etc/passwd.jpg"));
        assertFalse(ImageUrls.isAllowed("https://res.cloudinary.com/a.jpg\" onerror=\"x"));
    }

    @Test
    void unchangedValuesAreKeptEvenIfTheyPredateTheRule() {
        String legacy = "https://speedshift-api.onrender.com/uploads/old.jpg";
        assertDoesNotThrow(() -> ImageUrls.requireAllowedListingImages(legacy, legacy));
        assertThrows(ResponseStatusException.class, () -> ImageUrls.requireAllowedListingImages(legacy, null));
        assertDoesNotThrow(() -> ImageUrls.requireAll(List.of(legacy, "/uploads/new.jpg"), List.of(legacy)));
    }

    @Test
    void rejectsMalformedListsAndTooManyPhotos() {
        assertThrows(ResponseStatusException.class, () -> ImageUrls.requireAllowedListingImages("[not json", null));
        List<String> many = java.util.Collections.nCopies(ImageUrls.MAX_PHOTOS + 1, "/uploads/a.jpg");
        assertThrows(ResponseStatusException.class, () -> ImageUrls.requireAll(many, List.of()));
    }
}
