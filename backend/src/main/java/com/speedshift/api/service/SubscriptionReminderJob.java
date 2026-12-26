package com.speedshift.api.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class SubscriptionReminderJob {
    private final SubscriptionService subscriptionService;

    public SubscriptionReminderJob(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @Scheduled(cron = DailyJobs.CRON, zone = DailyJobs.ZONE)
    public void sendReminders() {
        subscriptionService.remindExpiringSubscriptions();
    }
}
