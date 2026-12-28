package com.speedshift.api.controller;

import com.speedshift.api.entity.User;
import com.speedshift.api.service.MessagePushService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Abonnement des navigateurs aux notifications de nouveaux messages. */
@RestController
@RequestMapping("/api")
public class PushController {

    public record KeyResponse(String publicKey) {}

    public record SubscribeRequest(@NotBlank @Size(max = 1000) String endpoint, @NotBlank @Size(max = 100) String p256dh,
                                   @NotBlank @Size(max = 40) String auth, @Size(max = 2) String lang) {}

    public record UnsubscribeRequest(@NotBlank @Size(max = 1000) String endpoint) {}

    private final MessagePushService push;

    public PushController(MessagePushService push) {
        this.push = push;
    }

    /** publicKey est null quand les notifications ne sont pas configurées sur le serveur. */
    @GetMapping("/public/push/key")
    public KeyResponse key() {
        return new KeyResponse(push.publicKey());
    }

    @PostMapping("/push/subscribe")
    public ResponseEntity<Void> subscribe(@Valid @RequestBody SubscribeRequest request, @AuthenticationPrincipal User user) {
        push.subscribe(user, request.endpoint(), request.p256dh(), request.auth(), request.lang() == null ? "fr" : request.lang());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/push/unsubscribe")
    public ResponseEntity<Void> unsubscribe(@Valid @RequestBody UnsubscribeRequest request, @AuthenticationPrincipal User user) {
        push.unsubscribe(user, request.endpoint());
        return ResponseEntity.noContent().build();
    }
}
