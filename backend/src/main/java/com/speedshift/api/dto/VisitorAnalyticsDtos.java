package com.speedshift.api.dto;

import java.time.LocalDate;
import java.util.List;

public class VisitorAnalyticsDtos {

    public record DailyVisitorCount(
        LocalDate date,
        long visitorCount
    ) {}

    public record VisitorStatsResponse(
        long periodUniqueVisitors,
        long allTimeUniqueVisitors,
        long todayVisitors,
        long thisMonthVisitors,
        List<DailyVisitorCount> dailyData
    ) {}

    public record VisitorCountResponse(
        long uniqueVisitors
    ) {}
}
