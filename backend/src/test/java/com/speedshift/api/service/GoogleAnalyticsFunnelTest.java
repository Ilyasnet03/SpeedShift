package com.speedshift.api.service;

import com.google.analytics.data.v1alpha.DimensionValue;
import com.google.analytics.data.v1alpha.FunnelSubReport;
import com.google.analytics.data.v1alpha.MetricHeader;
import com.google.analytics.data.v1alpha.MetricValue;
import com.google.analytics.data.v1alpha.Row;
import com.google.analytics.data.v1alpha.RunFunnelReportResponse;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GoogleAnalyticsFunnelTest {

    @Test
    void readsUsersAndCompletionRateFromFunnelTable() {
        var table = FunnelSubReport.newBuilder()
            .addMetricHeaders(MetricHeader.newBuilder().setName("funnelStepCompletionRate"))
            .addMetricHeaders(MetricHeader.newBuilder().setName("activeUsers"))
            .addRows(Row.newBuilder()
                .addDimensionValues(DimensionValue.newBuilder().setValue("1. Visites"))
                .addMetricValues(MetricValue.newBuilder().setValue("0.25"))
                .addMetricValues(MetricValue.newBuilder().setValue("40")));
        var visualization = FunnelSubReport.newBuilder()
            .addMetricHeaders(MetricHeader.newBuilder().setName("activeUsers"))
            .addRows(Row.newBuilder()
                .addDimensionValues(DimensionValue.newBuilder().setValue("1. Visites"))
                .addMetricValues(MetricValue.newBuilder().setValue("40")));
        var response = RunFunnelReportResponse.newBuilder()
            .setFunnelTable(table)
            .setFunnelVisualization(visualization)
            .build();

        var steps = GoogleAnalyticsService.funnelSteps(response);

        assertEquals(1, steps.size());
        assertEquals("1. Visites", steps.get(0).step());
        assertEquals(40, steps.get(0).users());
        assertEquals(0.25, steps.get(0).completionRate());
    }

    @Test
    void returnsNoStepsWhenFunnelTableIsEmpty() {
        assertTrue(GoogleAnalyticsService.funnelSteps(RunFunnelReportResponse.getDefaultInstance()).isEmpty());
    }

    @Test
    void rejectsIncompleteMetricRows() {
        var table = FunnelSubReport.newBuilder()
            .addMetricHeaders(MetricHeader.newBuilder().setName("activeUsers"))
            .addMetricHeaders(MetricHeader.newBuilder().setName("funnelStepCompletionRate"))
            .addRows(Row.newBuilder()
                .addDimensionValues(DimensionValue.newBuilder().setValue("1. Visites"))
                .addMetricValues(MetricValue.newBuilder().setValue("40")));
        var response = RunFunnelReportResponse.newBuilder().setFunnelTable(table).build();

        assertThrows(IllegalStateException.class, () -> GoogleAnalyticsService.funnelSteps(response));
    }
}
