package com.speedshift.api.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class SubscriptionReminderJob {
    private final SubscriptionService subscriptionService;

    public SubscriptionReminderJob(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @Scheduled(fixedDelay = 3600000)
    public void sendReminders() {
        subscriptionService.remindExpiringSubscriptions();
    }
}
