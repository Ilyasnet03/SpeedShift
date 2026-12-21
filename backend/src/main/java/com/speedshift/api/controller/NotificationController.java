package com.speedshift.api.controller;

import com.speedshift.api.dto.NotificationDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.NotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
@PreAuthorize("isAuthenticated()")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public ResponseEntity<List<NotificationDtos.NotificationResponse>> getNotifications(
        @AuthenticationPrincipal User user,
        @RequestParam(defaultValue = "50") int limit
    ) {
        return ResponseEntity.ok(notificationService.getNotifications(user.getId(), limit));
    }

    @GetMapping("/unread")
    public ResponseEntity<List<NotificationDtos.NotificationResponse>> getUnreadNotifications(
        @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(notificationService.getUnreadNotifications(user.getId()));
    }

    @GetMapping("/unread/count")
    public ResponseEntity<NotificationDtos.UnreadCountResponse> getUnreadCount(
        @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(new NotificationDtos.UnreadCountResponse(notificationService.getUnreadCount(user.getId())));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<Void> markAsRead(
        @PathVariable Long id,
        @AuthenticationPrincipal User user
    ) {
        notificationService.markAsRead(id, user.getId());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
        @PathVariable Long id,
        @AuthenticationPrincipal User user
    ) {
        notificationService.delete(id, user.getId());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Void> markAllAsRead(
        @AuthenticationPrincipal User user
    ) {
        notificationService.markAllAsRead(user.getId());
        return ResponseEntity.noContent().build();
    }
}
