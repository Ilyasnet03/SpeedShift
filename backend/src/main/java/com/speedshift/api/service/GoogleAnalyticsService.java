package com.speedshift.api.service;

import com.google.api.gax.core.FixedCredentialsProvider;
import com.google.analytics.data.v1beta.BetaAnalyticsDataClient;
import com.google.analytics.data.v1beta.BetaAnalyticsDataSettings;
import com.google.analytics.data.v1beta.DateRange;
import com.google.analytics.data.v1beta.Dimension;
import com.google.analytics.data.v1beta.Metric;
import com.google.analytics.data.v1beta.RunReportRequest;
import com.google.analytics.data.v1beta.RunReportResponse;
import com.google.auth.oauth2.GoogleCredentials;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsDay;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsResponse;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;

@Service
public class GoogleAnalyticsService {

    private static final String ANALYTICS_READONLY_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
    private static final DateTimeFormatter GA_DATE_FORMAT = DateTimeFormatter.BASIC_ISO_DATE;

    private final String propertyId;
    private final String credentialsJson;

    public GoogleAnalyticsService(
        @Value("${app.google-analytics.property-id:}") String propertyId,
        @Value("${app.google-analytics.credentials-json:}") String credentialsJson
    ) {
        this.propertyId = propertyId;
        this.credentialsJson = credentialsJson;
    }

    public GoogleAnalyticsResponse report(int requestedDays) {
        int days = Math.min(Math.max(requestedDays, 7), 90);
        if (propertyId.isBlank() || credentialsJson.isBlank()) {
            return new GoogleAnalyticsResponse(false, days, 0, 0, 0, List.of(), List.of());
        }

        try (BetaAnalyticsDataClient client = createClient()) {
            String property = "properties/" + propertyId;
            DateRange dateRange = DateRange.newBuilder()
                .setStartDate((days - 1) + "daysAgo")
                .setEndDate("today")
                .build();

            RunReportResponse totals = client.runReport(RunReportRequest.newBuilder()
                .setProperty(property)
                .addDateRanges(dateRange)
                .addMetrics(metric("activeUsers"))
                .addMetrics(metric("sessions"))
                .addMetrics(metric("screenPageViews"))
                .build());

            RunReportResponse daily = client.runReport(RunReportRequest.newBuilder()
                .setProperty(property)
                .addDateRanges(dateRange)
                .addDimensions(Dimension.newBuilder().setName("date"))
                .addMetrics(metric("activeUsers"))
                .addMetrics(metric("sessions"))
                .addMetrics(metric("screenPageViews"))
                .build());

            RunReportResponse sources = client.runReport(RunReportRequest.newBuilder()
                .setProperty(property)
                .addDateRanges(dateRange)
                .addDimensions(Dimension.newBuilder().setName("firstUserSourceMedium"))
                .addMetrics(metric("totalUsers"))
                .build());

            return new GoogleAnalyticsResponse(
                true,
                days,
                metricValue(totals, 0),
                metricValue(totals, 1),
                metricValue(totals, 2),
                IntStream.range(0, daily.getRowsCount())
                    .mapToObj(index -> {
                        var row = daily.getRows(index);
                        String date = LocalDate.parse(row.getDimensionValues(0).getValue(), GA_DATE_FORMAT).toString();
                        return new GoogleAnalyticsDay(date, value(row, 0), value(row, 1), value(row, 2));
                    })
                    .sorted(Comparator.comparing(GoogleAnalyticsDay::date))
                    .toList(),
                IntStream.range(0, sources.getRowsCount())
                    .mapToObj(index -> {
                        var row = sources.getRows(index);
                        return new GoogleAnalyticsSource(row.getDimensionValues(0).getValue(), value(row, 0));
                    })
                    .sorted(Comparator.comparingLong(GoogleAnalyticsSource::visitors).reversed()
                        .thenComparing(GoogleAnalyticsSource::source))
                    .limit(10)
                    .toList()
            );
        } catch (IOException exception) {
            throw new IllegalStateException("Impossible de charger les identifiants Google Analytics.", exception);
        }
    }

    private BetaAnalyticsDataClient createClient() throws IOException {
        GoogleCredentials credentials = GoogleCredentials.fromStream(
                new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8)))
            .createScoped(ANALYTICS_READONLY_SCOPE);
        BetaAnalyticsDataSettings settings = BetaAnalyticsDataSettings.newBuilder()
            .setCredentialsProvider(FixedCredentialsProvider.create(credentials))
            .build();
        return BetaAnalyticsDataClient.create(settings);
    }

    private Metric metric(String name) {
        return Metric.newBuilder().setName(name).build();
    }

    private long metricValue(RunReportResponse response, int index) {
        return response.getRowsCount() == 0 ? 0 : value(response.getRows(0), index);
    }

    private long value(com.google.analytics.data.v1beta.Row row, int index) {
        return Long.parseLong(row.getMetricValues(index).getValue());
    }
}
