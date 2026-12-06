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

        Map<LocalDate, VisitorAnalyticsDtos.DailyVisitorCount> dailyMap = new LinkedHashMap<>();

        LocalDate current = startDate.toLocalDate();
        LocalDate end = endDate.toLocalDate();
        while (!current.isAfter(end)) {
            dailyMap.put(current, new VisitorAnalyticsDtos.DailyVisitorCount(current, 0, 0, 0));
            current = current.plusDays(1);
        }

        for (Object[] row : results) {
            if (row[0] != null) {
                LocalDate date = row[0] instanceof java.sql.Date sqlDate ? sqlDate.toLocalDate() : (LocalDate) row[0];
                long visitors = ((Number) row[1]).longValue();
                long registered = ((Number) row[2]).longValue();
                long anonymous = ((Number) row[3]).longValue();
                dailyMap.put(date, new VisitorAnalyticsDtos.DailyVisitorCount(date, visitors, registered, anonymous));
            }
        }

        return dailyMap.entrySet().stream()
            .sorted(Map.Entry.comparingByKey())
            .map(Map.Entry::getValue)
            .collect(Collectors.toCollection(ArrayList::new));
    }
}
