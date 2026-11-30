package com.speedshift.api.controller;

import com.speedshift.api.dto.NotificationDtos;
import com.speedshift.api.entity.User;
import com.speedshift.api.service.NotificationService;
import org.springframework.http.HttpStatus;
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

    // ✅ FAILLE #1 FIXÉE: Ajout de userId pour vérifier la propriété
    @PatchMapping("/{id}/read")
    public ResponseEntity<Void> markAsRead(
            @PathVariable Long id,
            @AuthenticationPrincipal User user
    ) {
        notificationService.markAsRead(id, user.getId());  // Passer l'ID utilisateur
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Void> markAllAsRead(
            @AuthenticationPrincipal User user
    ) {
        notificationService.markAllAsRead(user.getId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    public ResponseEntity<List<NotificationDtos.NotificationResponse>> getNotifications(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "50")
            @jakarta.validation.constraints.Min(value = 1, message = "Le minimum est 1")
            @jakarta.validation.constraints.Max(value = 500, message = "Le maximum est 500")
            int limit
    ) {
        return ResponseEntity.ok(notificationService.getNotifications(user.getId(), limit));
    }

    @GetMapping("/unread/count")
    public ResponseEntity<NotificationDtos.UnreadCountResponse> getUnreadCount(
            @AuthenticationPrincipal User user
    ) {
        long unreadCount = notificationService.getUnreadCount(user.getId());
        return ResponseEntity.ok(new NotificationDtos.UnreadCountResponse(unreadCount));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteNotification(
            @PathVariable Long id,
            @AuthenticationPrincipal User user
    ) {
        notificationService.deleteNotification(id, user.getId());
        return ResponseEntity.noContent().build();
    }
}
