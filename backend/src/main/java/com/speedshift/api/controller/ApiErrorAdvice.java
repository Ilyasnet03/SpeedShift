package com.speedshift.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Renvoie au client le message rédigé dans le code (« Ce lien est déjà utilisé… »), et seulement celui-là :
 * les autres erreurs gardent la réponse par défaut, sans détail technique.
 */
@RestControllerAdvice
public class ApiErrorAdvice {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handle(ResponseStatusException exception, HttpServletRequest request) {
        int status = exception.getStatusCode().value();
        HttpStatus known = HttpStatus.resolve(status);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("timestamp", Instant.now().toString());
        body.put("status", status);
        body.put("error", known == null ? "Error" : known.getReasonPhrase());
        if (exception.getReason() != null) body.put("message", exception.getReason());
        body.put("path", request.getRequestURI());
        return ResponseEntity.status(exception.getStatusCode()).headers(exception.getHeaders()).body(body);
    }
}
