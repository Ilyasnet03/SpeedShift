package com.speedshift.api.controller;

import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RootRedirectController {

    @GetMapping("/")
    public ResponseEntity<Void> redirectToSite() {
        return ResponseEntity.status(HttpStatus.MOVED_PERMANENTLY)
            .location(URI.create("https://www.speedshift.ma"))
            .build();
    }
}
