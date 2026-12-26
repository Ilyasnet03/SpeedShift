package com.speedshift.api.service;

import org.junit.jupiter.api.Test;
import org.springframework.scheduling.support.CronExpression;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ListingViewScheduleJobCronTest {
    private static List<LocalTime> runsOverOneDay() {
        ZoneId zone = ZoneId.of(DailyJobs.ZONE);
        ZonedDateTime start = ZonedDateTime.of(2027, 1, 10, 0, 0, 0, 0, zone).minusSeconds(1);
        ZonedDateTime end = start.plusDays(1);
        List<LocalTime> runs = new ArrayList<>();
        for (String expression : List.of(ListingViewScheduleJob.DAY, ListingViewScheduleJob.NIGHT)) {
            CronExpression cron = CronExpression.parse(expression);
            for (ZonedDateTime next = cron.next(start); next != null && next.isBefore(end); next = cron.next(next)) {
                runs.add(next.toLocalTime());
            }
        }
        runs.sort(null);
        return runs;
    }

    @Test
    void runsEveryHalfHourByDayAndEveryTwoHoursAtNight() {
        List<LocalTime> runs = runsOverOneDay();
        assertThat(runs).filteredOn(time -> time.isBefore(LocalTime.of(7, 0)))
            .containsExactly(LocalTime.of(1, 0), LocalTime.of(3, 0), LocalTime.of(5, 0));
        assertThat(runs).filteredOn(time -> !time.isBefore(LocalTime.of(7, 0))).hasSize(34)
            .first().isEqualTo(LocalTime.of(7, 0));
        assertThat(runs).last().isEqualTo(LocalTime.of(23, 30));
        // Le passage de 8 h partage le réveil des tâches quotidiennes.
        assertThat(runs).contains(LocalTime.of(8, 0));
        assertThat(CronExpression.parse(DailyJobs.CRON).next(ZonedDateTime.of(2027, 1, 10, 0, 0, 0, 0, ZoneId.of(DailyJobs.ZONE))).toLocalTime())
            .isEqualTo(LocalTime.of(8, 0));
    }
}
