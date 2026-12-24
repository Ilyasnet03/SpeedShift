package com.speedshift.api.service;

import com.google.analytics.data.v1alpha.AlphaAnalyticsDataClient;
import com.google.analytics.data.v1alpha.AlphaAnalyticsDataSettings;
import com.google.analytics.data.v1alpha.FunnelEventFilter;
import com.google.analytics.data.v1alpha.FunnelFilterExpression;
import com.google.analytics.data.v1alpha.FunnelStep;
import com.google.analytics.data.v1alpha.RunFunnelReportRequest;
import com.google.analytics.data.v1alpha.RunFunnelReportResponse;
import com.google.api.gax.core.FixedCredentialsProvider;
import com.google.analytics.data.v1beta.BetaAnalyticsDataClient;
import com.google.analytics.data.v1beta.BetaAnalyticsDataSettings;
import com.google.analytics.data.v1beta.DateRange;
import com.google.analytics.data.v1beta.Dimension;
import com.google.analytics.data.v1beta.Filter;
import com.google.analytics.data.v1beta.FilterExpression;
import com.google.analytics.data.v1beta.Metric;
import com.google.analytics.data.v1beta.OrderBy;
import com.google.analytics.data.v1beta.RunReportRequest;
import com.google.analytics.data.v1beta.RunReportResponse;
import com.google.auth.oauth2.GoogleCredentials;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsConversionSource;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsDay;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsFunnelStep;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsLandingPage;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsResponse;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsSource;
import com.speedshift.api.dto.FeatureDtos.GoogleAnalyticsSourceDay;
import com.speedshift.api.dto.FeatureDtos.LabelCount;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.IntStream;

@Service
public class GoogleAnalyticsService {

    private static final Logger log = LoggerFactory.getLogger(GoogleAnalyticsService.class);
    private static final String ANALYTICS_READONLY_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
    private static final DateTimeFormatter GA_DATE_FORMAT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final List<String> CONVERSION_EVENTS = List.of("sign_up", "listing_contact");

    /** Les rapports GA4 sont coûteux en quota : on garde chaque période 10 minutes en mémoire. */
    private static final Duration CACHE_TTL = Duration.ofMinutes(10);

    private record CachedReport(GoogleAnalyticsResponse report, Instant expiresAt) {}

    private final String propertyId;
    private final String credentialsJson;
    private final Map<Integer, CachedReport> cache = new ConcurrentHashMap<>();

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
            return emptyReport(days);
        }
        CachedReport cached = cache.get(days);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) {
            return cached.report();
        }
        GoogleAnalyticsResponse fresh = fetchReport(days);
        cache.put(days, new CachedReport(fresh, Instant.now().plus(CACHE_TTL)));
        return fresh;
    }

    private GoogleAnalyticsResponse fetchReport(int days) {

        try {
            GoogleCredentials credentials = GoogleCredentials.fromStream(
                    new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8)))
                .createScoped(ANALYTICS_READONLY_SCOPE);
            String property = "properties/" + propertyId;
            DateRange dateRange = DateRange.newBuilder()
                .setStartDate((days - 1) + "daysAgo")
                .setEndDate("today")
                .build();

            try (BetaAnalyticsDataClient client = createClient(credentials);
                 AlphaAnalyticsDataClient funnelClient = createFunnelClient(credentials)) {
                RunReportResponse totals = runReport(client, property, dateRange,
                    List.of(), List.of("activeUsers", "sessions", "screenPageViews", "engagementRate", "averageSessionDuration"), null, null, 0);
                RunReportResponse daily = runReport(client, property, dateRange,
                    List.of("date"), List.of("activeUsers", "sessions", "screenPageViews"), null, null, 0);
                RunReportResponse sources = runReport(client, property, dateRange,
                    List.of("firstUserSourceMedium"), List.of("totalUsers"), null, "totalUsers", 10);
                RunReportResponse devices = runReport(client, property, dateRange,
                    List.of("deviceCategory"), List.of("activeUsers"), null, "activeUsers", 10);
                RunReportResponse countries = runReport(client, property, dateRange,
                    List.of("country"), List.of("activeUsers"), null, "activeUsers", 50);
                RunReportResponse cities = runReport(client, property, dateRange,
                    List.of("city", "country"), List.of("activeUsers"), null, "activeUsers", 50);
                RunReportResponse landingPages = runReport(client, property, dateRange,
                    List.of("landingPagePlusQueryString"), List.of("sessions", "activeUsers"), null, "sessions", 10);
                RunReportResponse newVsReturning = runReport(client, property, dateRange,
                    List.of("newVsReturning"), List.of("activeUsers"), null, "activeUsers", 10);
                RunReportResponse conversions = runReport(client, property, dateRange,
                    List.of("eventName"), List.of("totalUsers"), conversionEventFilter(), null, 10);
                RunReportResponse conversionsBySource = runReport(client, property, dateRange,
                    List.of("sessionSourceMedium", "eventName"), List.of("totalUsers"), conversionEventFilter(), "totalUsers", 100);
                RunReportResponse sourceTrends = runReport(client, property, dateRange,
                    List.of("date", "sessionSourceMedium"), List.of("sessions"), null, "sessions", 500);
                RunFunnelReportResponse funnel = runFunnelReport(funnelClient, property, days);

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
                        .toList(),
                    labelCounts(devices, 0, 0),
                    labelCounts(countries, 0, 0),
                    IntStream.range(0, cities.getRowsCount())
                        .mapToObj(index -> {
                            var row = cities.getRows(index);
                            return new LabelCount(
                                row.getDimensionValues(0).getValue() + " · " + row.getDimensionValues(1).getValue(),
                                value(row, 0));
                        })
                        .toList(),
                    IntStream.range(0, landingPages.getRowsCount())
                        .mapToObj(index -> {
                            var row = landingPages.getRows(index);
                            return new GoogleAnalyticsLandingPage(
                                row.getDimensionValues(0).getValue(), value(row, 0), value(row, 1));
                        })
                        .toList(),
                    labelCounts(newVsReturning, 0, 0),
                    conversionUsers(conversions, "sign_up"),
                    conversionUsers(conversions, "listing_contact"),
                    conversionSources(conversionsBySource),
                    sourceTrends(sourceTrends),
                    funnelSteps(funnel),
                    decimalMetric(totals, 3),
                    decimalMetric(totals, 4)
                );
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Impossible de charger les identifiants Google Analytics.", exception);
        }
    }

    private GoogleAnalyticsResponse emptyReport(int days) {
        return new GoogleAnalyticsResponse(false, days, 0, 0, 0, List.of(), List.of(), List.of(), List.of(),
            List.of(), List.of(), List.of(), 0, 0, List.of(), List.of(), List.of(), 0, 0);
    }

    private BetaAnalyticsDataClient createClient(GoogleCredentials credentials) throws IOException {
        BetaAnalyticsDataSettings settings = BetaAnalyticsDataSettings.newBuilder()
            .setCredentialsProvider(FixedCredentialsProvider.create(credentials))
            .build();
        return BetaAnalyticsDataClient.create(settings);
    }

    private AlphaAnalyticsDataClient createFunnelClient(GoogleCredentials credentials) throws IOException {
        AlphaAnalyticsDataSettings settings = AlphaAnalyticsDataSettings.newBuilder()
            .setCredentialsProvider(FixedCredentialsProvider.create(credentials))
            .build();
        return AlphaAnalyticsDataClient.create(settings);
    }

    private RunReportResponse runReport(
        BetaAnalyticsDataClient client,
        String property,
        DateRange dateRange,
        List<String> dimensions,
        List<String> metrics,
        FilterExpression dimensionFilter,
        String sortMetric,
        long limit
    ) {
        RunReportRequest.Builder request = RunReportRequest.newBuilder()
            .setProperty(property)
            .addDateRanges(dateRange);
        dimensions.forEach(name -> request.addDimensions(Dimension.newBuilder().setName(name)));
        metrics.forEach(name -> request.addMetrics(Metric.newBuilder().setName(name)));
        if (dimensionFilter != null) request.setDimensionFilter(dimensionFilter);
        if (sortMetric != null) {
            request.addOrderBys(OrderBy.newBuilder()
                .setMetric(OrderBy.MetricOrderBy.newBuilder().setMetricName(sortMetric))
                .setDesc(true));
        }
        if (limit > 0) request.setLimit(limit);
        return client.runReport(request.build());
    }

    private FilterExpression conversionEventFilter() {
        return FilterExpression.newBuilder()
            .setFilter(Filter.newBuilder()
                .setFieldName("eventName")
                .setInListFilter(Filter.InListFilter.newBuilder()
                    .addAllValues(CONVERSION_EVENTS)
                    .setCaseSensitive(true)))
            .build();
    }

    private RunFunnelReportResponse runFunnelReport(AlphaAnalyticsDataClient client, String property, int days) {
        RunFunnelReportRequest.Builder request = RunFunnelReportRequest.newBuilder()
            .setProperty(property)
            .addDateRanges(com.google.analytics.data.v1alpha.DateRange.newBuilder()
                .setStartDate((days - 1) + "daysAgo")
                .setEndDate("today"));
        request.getFunnelBuilder()
            .addSteps(funnelStep("Visites", "session_start"))
            .addSteps(funnelStep("Inscriptions validées", "sign_up"))
            .addSteps(funnelStep("Contacts annonce", "listing_contact"));
        return client.runFunnelReport(request.build());
    }

    private FunnelStep funnelStep(String name, String eventName) {
        return FunnelStep.newBuilder()
            .setName(name)
            .setFilterExpression(FunnelFilterExpression.newBuilder()
                .setFunnelEventFilter(FunnelEventFilter.newBuilder().setEventName(eventName)))
            .build();
    }

    private List<LabelCount> labelCounts(RunReportResponse response, int dimensionIndex, int metricIndex) {
        return IntStream.range(0, response.getRowsCount())
            .mapToObj(index -> {
                var row = response.getRows(index);
                return new LabelCount(row.getDimensionValues(dimensionIndex).getValue(), value(row, metricIndex));
            })
            .toList();
    }

    private List<GoogleAnalyticsConversionSource> conversionSources(RunReportResponse response) {
        Map<String, long[]> totalsBySource = new HashMap<>();
        for (int i = 0; i < response.getRowsCount(); i++) {
            var row = response.getRows(i);
            long[] totals = totalsBySource.computeIfAbsent(row.getDimensionValues(0).getValue(), key -> new long[2]);
            String eventName = row.getDimensionValues(1).getValue();
            if ("sign_up".equals(eventName)) totals[0] += value(row, 0);
            if ("listing_contact".equals(eventName)) totals[1] += value(row, 0);
        }
        return totalsBySource.entrySet().stream()
            .map(entry -> new GoogleAnalyticsConversionSource(entry.getKey(), entry.getValue()[0], entry.getValue()[1]))
            .sorted(Comparator.comparingLong((GoogleAnalyticsConversionSource item) -> item.signups() + item.contacts())
                .reversed().thenComparing(GoogleAnalyticsConversionSource::source))
            .limit(10)
            .toList();
    }

    private List<GoogleAnalyticsSourceDay> sourceTrends(RunReportResponse response) {
        return IntStream.range(0, response.getRowsCount())
            .mapToObj(index -> {
                var row = response.getRows(index);
                String date = LocalDate.parse(row.getDimensionValues(0).getValue(), GA_DATE_FORMAT).toString();
                return new GoogleAnalyticsSourceDay(date, row.getDimensionValues(1).getValue(), value(row, 0));
            })
            .sorted(Comparator.comparing(GoogleAnalyticsSourceDay::date)
                .thenComparing(GoogleAnalyticsSourceDay::source))
            .toList();
    }

    static List<GoogleAnalyticsFunnelStep> funnelSteps(RunFunnelReportResponse response) {
        var report = response.getFunnelTable();
        if (report.getRowsCount() == 0) return List.of();
        Map<String, Integer> metricIndices = new HashMap<>();
        for (int index = 0; index < report.getMetricHeadersCount(); index++) {
            metricIndices.put(report.getMetricHeaders(index).getName(), index);
        }
        Integer usersIndex = metricIndices.get("activeUsers");
        Integer completionIndex = metricIndices.get("funnelStepCompletionRate");
        List<GoogleAnalyticsFunnelStep> steps = new ArrayList<>();
        for (int index = 0; index < report.getRowsCount(); index++) {
            var row = report.getRows(index);
            if (row.getDimensionValuesCount() == 0 || row.getDimensionValues(0).getValue().isBlank()) {
                log.warn("Rapport d'entonnoir GA4 invalide : nom de l'étape absent à la ligne {}.", index);
                return null;
            }
            Long users = null;
            Double completionRate = null;
            if (usersIndex != null && usersIndex < row.getMetricValuesCount() && !row.getMetricValues(usersIndex).getValue().isBlank()) {
                users = Long.parseLong(row.getMetricValues(usersIndex).getValue());
            }
            if (completionIndex != null && completionIndex < row.getMetricValuesCount() && !row.getMetricValues(completionIndex).getValue().isBlank()) {
                completionRate = Double.parseDouble(row.getMetricValues(completionIndex).getValue());
            }
            if (users == null || completionRate == null) {
                log.warn("Rapport d'entonnoir GA4 incomplet à la ligne {} : {} métriques, indices utilisateurs={} et taux={}.",
                    index, row.getMetricValuesCount(), usersIndex, completionIndex);
            }
            steps.add(new GoogleAnalyticsFunnelStep(row.getDimensionValues(0).getValue(), users, completionRate));
        }
        return steps;
    }

    private long conversionUsers(RunReportResponse response, String eventName) {
        for (int index = 0; index < response.getRowsCount(); index++) {
            var row = response.getRows(index);
            if (eventName.equals(row.getDimensionValues(0).getValue())) return value(row, 0);
        }
        return 0;
    }

    private long metricValue(RunReportResponse response, int index) {
        return response.getRowsCount() == 0 ? 0 : value(response.getRows(0), index);
    }

    private double decimalMetric(RunReportResponse response, int index) {
        if (response.getRowsCount() == 0 || response.getRows(0).getMetricValuesCount() <= index) return 0;
        String raw = response.getRows(0).getMetricValues(index).getValue();
        try {
            return raw.isBlank() ? 0 : Double.parseDouble(raw);
        } catch (NumberFormatException exception) {
            return 0;
        }
    }

    private long value(com.google.analytics.data.v1beta.Row row, int index) {
        return Long.parseLong(row.getMetricValues(index).getValue());
    }
}
