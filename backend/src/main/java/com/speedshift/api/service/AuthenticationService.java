package com.speedshift.api.service;

import com.speedshift.api.dto.AuthDtos.AuthResponse;
import com.speedshift.api.dto.AuthDtos.ForgotPasswordRequest;
import com.speedshift.api.dto.AuthDtos.LoginRequest;
import com.speedshift.api.dto.AuthDtos.PendingVerificationResponse;
import com.speedshift.api.dto.AuthDtos.RegisterRequest;
import com.speedshift.api.dto.AuthDtos.ResendCodeRequest;
import com.speedshift.api.dto.AuthDtos.ResetPasswordRequest;
import com.speedshift.api.dto.AuthDtos.VerifyEmailRequest;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.security.RateLimiter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDateTime;

@Service
public class AuthenticationService {

    private static final Logger log = LoggerFactory.getLogger(AuthenticationService.class);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int MAX_ATTEMPTS = 5;
    private static final int RESEND_DELAY_SECONDS = 60;
    private static final int LOGIN_ATTEMPTS_PER_ACCOUNT = 8;
    private static final java.time.Duration LOGIN_WINDOW = java.time.Duration.ofMinutes(15);
    /** Codes (vérification, réinitialisation, avertissement) envoyés au plus par adresse et par heure, quelle que soit l'IP. */
    private static final int CODES_PER_ACCOUNT = 5;
    private static final java.time.Duration CODES_WINDOW = java.time.Duration.ofHours(1);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final NotificationService notificationService;
    private final String adminEmail;
    private final RateLimiter rateLimiter;
    private final boolean rateLimitEnabled;

    public AuthenticationService(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        AuthenticationManager authenticationManager,
        JwtService jwtService,
        EmailService emailService,
        NotificationService notificationService,
        @Value("${ADMIN_EMAIL:}") String adminEmail,
        RateLimiter rateLimiter,
        @Value("${app.rate-limit.enabled:true}") boolean rateLimitEnabled
    ) {
        this.rateLimiter = rateLimiter;
        this.rateLimitEnabled = rateLimitEnabled;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.emailService = emailService;
        this.notificationService = notificationService;
        this.adminEmail = adminEmail;
    }

    public PendingVerificationResponse register(RegisterRequest request) {
        User user = userRepository.findByEmail(request.email()).orElse(null);
        if (user != null && user.isEmailVerified()) {
            // Même réponse que pour une nouvelle inscription : on ne révèle pas quelles adresses ont un compte.
            // Le titulaire reçoit un e-mail l'invitant à se connecter ou à réinitialiser son mot de passe.
            if (codeQuotaAvailable(user.getEmail())) {
                try {
                    emailService.sendAccountAlreadyExists(user.getEmail(), user.getFirstName());
                } catch (RuntimeException exception) {
                    log.error("Échec de l'envoi de l'avertissement de compte existant", exception);
                }
            }
            return new PendingVerificationResponse(request.email(), true);
        }
        if (!codeQuotaAvailable(request.email())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de codes demandés pour cette adresse. Réessayez dans une heure.");
        }
        if (user == null) {
            // Les nouveaux comptes sont enregistrés en minuscules : plus de doublon possible selon la casse.
            user = User.builder().email(request.email().trim().toLowerCase(java.util.Locale.ROOT)).enabled(true)
                .twoFactorEnabled(false).createdAt(LocalDateTime.now()).build();
        }
        user.setRole(Boolean.TRUE.equals(request.agency()) ? User.Role.AGENCY : User.Role.CLIENT);
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setPhone(normalizeMoroccanPhone(request.phone()));
        user.setPassword(passwordEncoder.encode(request.password()));
        user.setEmailVerified(false);
        user.setUpdatedAt(LocalDateTime.now());
        if (user.getReferredById() == null && request.referralCode() != null && !request.referralCode().isBlank()) {
            User referrer = userRepository.findByReferralCode(request.referralCode().trim().toUpperCase()).orElse(null);
            if (referrer != null && !referrer.getEmail().equalsIgnoreCase(user.getEmail())) {
                user.setReferredById(referrer.getId());
            }
        }

        issueVerificationCode(user);
        return new PendingVerificationResponse(user.getEmail(), true);
    }

    public AuthResponse verifyEmail(VerifyEmailRequest request) {
        User user = userRepository.findByEmail(request.email())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide"));
        if (user.isEmailVerified()) {
            // Ne jamais émettre de jeton sans code valide : un compte déjà vérifié se connecte avec son mot de passe.
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide");
        }
        if (user.getVerificationCode() == null || user.getVerificationExpiresAt() == null
            || user.getVerificationExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.GONE, "Code expiré");
        }
        if (user.getVerificationAttempts() >= MAX_ATTEMPTS) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de tentatives");
        }
        if (!passwordEncoder.matches(request.code(), user.getVerificationCode())) {
            user.setVerificationAttempts(user.getVerificationAttempts() + 1);
            userRepository.save(user);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide");
        }

        user.setEmailVerified(true);
        user.setVerificationCode(null);
        user.setVerificationExpiresAt(null);
        user.setVerificationAttempts(0);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
        promoteConfiguredAdmin(user);
        return issueTokens(user);
    }

    public PendingVerificationResponse resendCode(ResendCodeRequest request) {
        if (!codeQuotaAvailable(request.email())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de codes demandés pour cette adresse. Réessayez dans une heure.");
        }
        User user = userRepository.findByEmail(request.email()).orElse(null);
        if (user != null && !user.isEmailVerified()) {
            if (user.getVerificationSentAt() != null
                && user.getVerificationSentAt().isAfter(LocalDateTime.now().minusSeconds(RESEND_DELAY_SECONDS))) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Patientez avant de redemander un code");
            }
            issueVerificationCode(user);
        }
        return new PendingVerificationResponse(request.email(), true);
    }

    public void requestPasswordReset(ForgotPasswordRequest request) {
        User user = userRepository.findByEmail(request.email()).orElse(null);
        if (user == null || !user.isEmailVerified()) {
            return;
        }
        if (user.getPasswordResetSentAt() != null
            && user.getPasswordResetSentAt().isAfter(LocalDateTime.now().minusSeconds(RESEND_DELAY_SECONDS))) {
            return;
        }
        if (!codeQuotaAvailable(user.getEmail())) {
            return;
        }

        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        user.setPasswordResetCode(passwordEncoder.encode(code));
        user.setPasswordResetExpiresAt(LocalDateTime.now().plusMinutes(15));
        user.setPasswordResetSentAt(LocalDateTime.now());
        user.setPasswordResetAttempts(0);
        userRepository.save(user);
        try {
            emailService.sendPasswordResetCode(user.getEmail(), user.getFirstName(), code);
        } catch (RuntimeException exception) {
            log.error("Échec de l'envoi du code de réinitialisation à {}", user.getEmail(), exception);
        }
    }

    public void resetPassword(ResetPasswordRequest request) {
        User user = userRepository.findByEmail(request.email())
            .filter(User::isEmailVerified)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide"));
        if (user.getPasswordResetAttempts() >= MAX_ATTEMPTS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide ou expiré");
        }
        if (user.getPasswordResetCode() == null || user.getPasswordResetExpiresAt() == null
            || user.getPasswordResetExpiresAt().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide ou expiré");
        }
        if (!passwordEncoder.matches(request.code(), user.getPasswordResetCode())) {
            user.setPasswordResetAttempts(user.getPasswordResetAttempts() + 1);
            userRepository.save(user);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code invalide");
        }

        user.setPassword(passwordEncoder.encode(request.password()));
        // Déconnecte toutes les sessions ouvertes avec l'ancien mot de passe.
        user.setTokensValidAfter(java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
        user.setPasswordResetCode(null);
        user.setPasswordResetExpiresAt(null);
        user.setPasswordResetAttempts(0);
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
    }

    private void issueVerificationCode(User user) {
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        user.setVerificationCode(passwordEncoder.encode(code));
        user.setVerificationExpiresAt(LocalDateTime.now().plusMinutes(15));
        user.setVerificationSentAt(LocalDateTime.now());
        user.setVerificationAttempts(0);
        userRepository.save(user);
        try {
            emailService.sendVerificationCode(user.getEmail(), user.getFirstName(), code);
        } catch (RuntimeException exception) {
            log.error("Échec de l'envoi du code de vérification à {}", user.getEmail(), exception);
        }
    }

    public AuthResponse login(LoginRequest request) {
        // Limite par compte, en plus de la limite par IP du RateLimitFilter :
        // empêche de tester des mots de passe sur un même compte depuis plusieurs adresses.
        if (rateLimitEnabled && request.email() != null
            && rateLimiter.tryAcquire("login-account:" + request.email().trim().toLowerCase(java.util.Locale.ROOT),
                LOGIN_ATTEMPTS_PER_ACCOUNT, LOGIN_WINDOW) > 0) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                "Trop de tentatives de connexion sur ce compte. Réessayez dans 15 minutes.");
        }
        authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(request.email(), request.password())
        );

        User user = userRepository.findByEmail(request.email())
            .orElseThrow(() -> new IllegalArgumentException("Identifiants invalides"));
        if (!user.isEmailVerified()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED");
        }
        promoteConfiguredAdmin(user);
        return issueTokens(user);
    }

    /** Quota d'envoi de codes par adresse e-mail (indépendant de l'IP, donc non contournable en changeant d'adresse). */
    private boolean codeQuotaAvailable(String email) {
        if (!rateLimitEnabled || email == null) return true;
        return rateLimiter.tryAcquire("codes-account:" + email.trim().toLowerCase(java.util.Locale.ROOT),
            CODES_PER_ACCOUNT, CODES_WINDOW) == 0;
    }

    private void promoteConfiguredAdmin(User user) {
        if (!adminEmail.isBlank()
            && adminEmail.equalsIgnoreCase(user.getEmail())
            && user.getRole() != User.Role.ADMIN) {
            user.setRole(User.Role.ADMIN);
            user.setUpdatedAt(LocalDateTime.now());
            userRepository.save(user);
        }
    }

    private String normalizeMoroccanPhone(String phone) {
        return PhoneNumbers.normalizeMoroccan(phone);
    }

    private AuthResponse issueTokens(User user) {
        String accessToken = jwtService.generateToken(user);
        boolean isPremium = user.getPremiumUntil() != null && user.getPremiumUntil().isAfter(java.time.Instant.now());
        long unreadCount = notificationService.getUnreadCount(user.getId());
        return new AuthResponse(
            accessToken,
            user.getEmail(),
            user.getFirstName(),
            user.getLastName(),
            user.getRole().name(),
            isPremium,
            user.getPremiumUntil(),
            unreadCount
        );
    }
}
