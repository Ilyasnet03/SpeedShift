package com.speedshift.api.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.function.Function;

@Service
public class JwtService {

    @Value("${jwt.secret}")
    private String secretKey;

    @Value("${jwt.expiration-ms}")
    private long jwtExpirationMs;

    @Value("${jwt.refresh-expiration-ms}")
    private long refreshExpirationMs;

    /** Ancienne valeur par défaut, publique dans le dépôt : elle ne doit jamais signer de jetons. */
    static final String LEGACY_DEFAULT_SECRET = "speedshift-super-secret-key-should-be-changed-for-production";
    static final int MIN_SECRET_BYTES = 32;

    /**
     * Refuse de démarrer sans secret JWT solide : avec un secret connu ou absent,
     * n'importe qui pourrait fabriquer un jeton administrateur.
     */
    @PostConstruct
    void validateSecret() {
        if (secretKey == null || secretKey.isBlank()) {
            throw new IllegalStateException("JWT_SECRET est obligatoire : définissez une valeur aléatoire d'au moins "
                + MIN_SECRET_BYTES + " caractères (par exemple : openssl rand -base64 48).");
        }
        if (LEGACY_DEFAULT_SECRET.equals(secretKey)) {
            throw new IllegalStateException("JWT_SECRET utilise l'ancienne valeur par défaut publique : remplacez-la par une valeur aléatoire.");
        }
        if (secretKey.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET doit contenir au moins " + MIN_SECRET_BYTES + " octets.");
        }
    }

    static final String TYPE_CLAIM = "typ";
    static final String ACCESS = "access";
    static final String REFRESH = "refresh";

    public String generateToken(UserDetails userDetails) {
        return buildToken(userDetails.getUsername(), jwtExpirationMs, ACCESS);
    }

    public String generateRefreshToken(UserDetails userDetails) {
        return buildToken(userDetails.getUsername(), refreshExpirationMs, REFRESH);
    }

    public String extractUsername(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    /**
     * Jeton d'accès valable pour ce compte : bonne signature, non expiré, pas un jeton de rafraîchissement
     * (qui vit 7 jours) et émis après la dernière réinitialisation du mot de passe.
     */
    public boolean isTokenValid(String token, UserDetails userDetails) {
        final Claims claims = Jwts.parser().verifyWith(getSignInKey()).build().parseSignedClaims(token).getPayload();
        if (!userDetails.getUsername().equals(claims.getSubject())) return false;
        if (claims.getExpiration() == null || claims.getExpiration().before(new Date())) return false;
        if (REFRESH.equals(claims.get(TYPE_CLAIM, String.class))) return false;
        if (userDetails instanceof com.speedshift.api.entity.User user && user.getTokensValidAfter() != null) {
            Date issuedAt = claims.getIssuedAt();
            return issuedAt != null && !issuedAt.toInstant().isBefore(user.getTokensValidAfter());
        }
        return true;
    }

    private String buildToken(String subject, long expirationMs, String type) {
        return Jwts.builder()
            .subject(subject)
            .claim(TYPE_CLAIM, type)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + expirationMs))
            .signWith(getSignInKey())
            .compact();
    }

    private <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = Jwts.parser()
            .verifyWith(getSignInKey())
            .build()
            .parseSignedClaims(token)
            .getPayload();
        return claimsResolver.apply(claims);
    }

    private SecretKey getSignInKey() {
        byte[] keyBytes = secretKey.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }
}
