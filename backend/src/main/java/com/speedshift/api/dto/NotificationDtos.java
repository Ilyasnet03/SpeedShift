package com.speedshift.api.dto;

import java.time.LocalDateTime;

public class NotificationDtos {

    public record NotificationResponse(
        Long id,
        String type,
        String title,
        String message,
        Long relatedListingId,
        String link,
        boolean read,
        LocalDateTime createdAt,
        LocalDateTime readAt
    ) {}

    public record UnreadCountResponse(
        long unreadCount
    ) {}
}
