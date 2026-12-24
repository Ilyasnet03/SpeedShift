package com.speedshift.api.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class StoreSlugTest {

    @Test
    void slugifyStripsAccentsAndPunctuation() {
        assertEquals("garage-atlas-fes", DealerStoreService.slugify("  Garage Atlas – Fès! "));
        assertEquals("moto-center-2", DealerStoreService.slugify("MOTO   center #2"));
        assertEquals("", DealerStoreService.slugify("---"));
        assertTrue(DealerStoreService.slugify("a".repeat(80)).length() <= DealerStoreService.SLUG_MAX);
    }

    @Test
    void slugMustContainALetterAndHaveAReasonableLength() {
        assertTrue(DealerStoreService.isValidSlug("atlas-motors"));
        assertTrue(DealerStoreService.isValidSlug("garage-2"));
        assertFalse(DealerStoreService.isValidSlug("12"));
        assertFalse(DealerStoreService.isValidSlug("1234"));
        assertFalse(DealerStoreService.isValidSlug("ab"));
        assertFalse(DealerStoreService.isValidSlug("atlas--motors"));
        assertFalse(DealerStoreService.isValidSlug("-atlas"));
    }
}
