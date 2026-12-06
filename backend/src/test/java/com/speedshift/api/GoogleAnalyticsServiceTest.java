package com.speedshift.api;

import com.speedshift.api.service.GoogleAnalyticsService;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GoogleAnalyticsServiceTest {

    @Test
    void reportsWhenGoogleAnalyticsIsNotConfigured() {
        var response = new GoogleAnalyticsService("", "").report(30);

        assertFalse(response.configured());
        assertEquals(30, response.days());
        assertTrue(response.dailyData().isEmpty());
        assertTrue(response.visitorSources().isEmpty());
    }

    @Test
    void clampsRequestedReportPeriodToSupportedRange() {
        var response = new GoogleAnalyticsService("", "").report(365);

        assertEquals(90, response.days());
    }
}
