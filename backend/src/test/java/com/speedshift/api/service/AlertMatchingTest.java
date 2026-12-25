package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.SavedSearch;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class AlertMatchingTest {

    private static Listing listing(String title, String brand, String city, int price) {
        return Listing.builder().title(title).brand(brand).category("Voitures").city(city).price(BigDecimal.valueOf(price)).build();
    }

    @Test
    void matchingIgnoresAccentsCaseAndPunctuation() {
        SavedSearch search = SavedSearch.builder().category("voitures").city("fes").query("classe-G").build();
        assertTrue(AlertService.matches(search, listing("Mercedes Classe G 63", "Mercedes", "Fès", 900000)));
        assertFalse(AlertService.matches(search, listing("Mercedes Classe A", "Mercedes", "Fès", 300000)));
    }

    @Test
    void everyKeywordMustAppearInTitleBrandOrModel() {
        SavedSearch search = SavedSearch.builder().query("mercedes 63").build();
        assertTrue(AlertService.matches(search, listing("Classe G 63 AMG", "Mercedes", "Rabat", 1)));
        assertFalse(AlertService.matches(search, listing("Classe G 500", "Mercedes", "Rabat", 1)));
    }

    @Test
    void priceBoundsAreInclusive() {
        SavedSearch search = SavedSearch.builder().priceMin(BigDecimal.valueOf(100)).priceMax(BigDecimal.valueOf(200)).build();
        assertTrue(AlertService.matches(search, listing("x", null, null, 100)));
        assertTrue(AlertService.matches(search, listing("x", null, null, 200)));
        assertFalse(AlertService.matches(search, listing("x", null, null, 201)));
    }

    @Test
    void labelAndPriceAreReadable() {
        SavedSearch search = SavedSearch.builder().query("R1").category("Motos").city("Casablanca").priceMax(BigDecimal.valueOf(90000)).build();
        assertEquals("R1, Motos, Casablanca, jusqu'à 90 000 DH", AlertService.label(search));
    }
}
