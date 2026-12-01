package com.speedshift.api.service;

import com.speedshift.api.dto.VisitorAnalyticsDtos;
import com.speedshift.api.repository.SiteVisitRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class VisitorAnalyticsService {

    private final SiteVisitRepository siteVisitRepository;

    public VisitorAnalyticsService(SiteVisitRepository siteVisitRepository) {
        this.siteVisitRepository = siteVisitRepository;
    }

    public VisitorAnalyticsDtos.VisitorStatsResponse getVisitorStats(int days) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime startDate = LocalDate.now().minusDays(days - 1L).atStartOfDay();

        long totalUnique = siteVisitRepository.countUniqueVisitors(startDate, now);
        long allTimeUnique = siteVisitRepository.countAllUniqueVisitors();

        LocalDateTime todayStart = LocalDateTime.of(LocalDate.now(), LocalTime.MIDNIGHT);
        LocalDateTime todayEnd = todayStart.plusDays(1);
        long todayVisitors = siteVisitRepository.countUniqueVisitors(todayStart, todayEnd);

        LocalDateTime monthStart = LocalDateTime.of(LocalDate.now().withDayOfMonth(1), LocalTime.MIDNIGHT);
        LocalDateTime monthEnd = monthStart.plusMonths(1);
        long monthVisitors = siteVisitRepository.countUniqueVisitors(monthStart, monthEnd);

        List<VisitorAnalyticsDtos.DailyVisitorCount> dailyData = getDailyVisitorCounts(startDate, now);

        return new VisitorAnalyticsDtos.VisitorStatsResponse(
            totalUnique,
            allTimeUnique,
            todayVisitors,
            monthVisitors,
            dailyData
        );
    }

    public long getTotalUniqueVisitors() {
        return siteVisitRepository.countAllUniqueVisitors();
    }

    public long getVisitorsInRange(LocalDateTime start, LocalDateTime end) {
        return siteVisitRepository.countUniqueVisitors(start, end);
    }

    private List<VisitorAnalyticsDtos.DailyVisitorCount> getDailyVisitorCounts(LocalDateTime startDate, LocalDateTime endDate) {
        List<Object[]> results = siteVisitRepository.countVisitorsByDay(startDate, endDate);

        Map<LocalDate, Long> dailyMap = new LinkedHashMap<>();

        // Initialize all dates in range with 0
        LocalDate current = startDate.toLocalDate();
        LocalDate end = endDate.toLocalDate();
        while (!current.isAfter(end)) {
            dailyMap.put(current, 0L);
            current = current.plusDays(1);
        }

        // Fill in actual data
        for (Object[] row : results) {
            if (row[0] != null && row[1] != null) {
                LocalDate date = row[0] instanceof java.sql.Date sqlDate ? sqlDate.toLocalDate() : (LocalDate) row[0];
                long count = ((Number) row[1]).longValue();
                dailyMap.put(date, count);
            }
        }

        // Convert to list sorted by date
        return dailyMap.entrySet().stream()
            .sorted(Map.Entry.comparingByKey())
            .map(e -> new VisitorAnalyticsDtos.DailyVisitorCount(e.getKey(), e.getValue()))
            .collect(Collectors.toCollection(ArrayList::new));
    }
}
