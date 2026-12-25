package com.speedshift.api.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final String BREVO_URL = "https://api.brevo.com/v3/smtp/email";

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String from;
    private final String brevoApiKey;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper mapper = new ObjectMapper();
    /**
     * Les e-mails d'authentification partent en arrière-plan : la réponse HTTP prend le même temps
     * que l'adresse ait un compte ou non (sinon la durée trahirait les comptes existants).
     */
    private final java.util.concurrent.Executor background = java.util.concurrent.Executors.newFixedThreadPool(2, task -> {
        Thread thread = new Thread(task, "auth-mail");
        thread.setDaemon(true);
        return thread;
    });

    public EmailService(ObjectProvider<JavaMailSender> mailSender,
                        @Value("${app.mail-from:}") String from,
                        @Value("${app.brevo-api-key:}") String brevoApiKey) {
        this.mailSender = mailSender;
        this.from = from;
        this.brevoApiKey = brevoApiKey;
    }

    // Priorité à l'API HTTP Brevo (les hébergeurs gratuits bloquent le SMTP sortant), puis SMTP, puis logs.
    public void sendVerificationCode(String to, String firstName, String code) {
        String subject = "SpeedShift : votre code de vérification";
        String text = "Bonjour " + firstName + ",\n\n"
            + "Votre code de vérification SpeedShift est : " + code + "\n\n"
            + "Il est valable 15 minutes. Si vous n'êtes pas à l'origine de cette inscription, ignorez cet e-mail.\n\n"
            + "L'équipe SpeedShift";

        deliverInBackground(to, subject, text, "code de vérification = " + code);
    }

    public void sendPasswordResetCode(String to, String firstName, String code) {
        String subject = "SpeedShift : réinitialisation de votre mot de passe";
        String text = "Bonjour " + firstName + ",\n\n"
            + "Votre code de réinitialisation SpeedShift est : " + code + "\n\n"
            + "Il est valable 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\n"
            + "L'équipe SpeedShift";

        deliverInBackground(to, subject, text, "code de réinitialisation de mot de passe");
    }

    /** Envoyé quand quelqu'un tente de créer un compte avec une adresse déjà inscrite. */
    public void sendAccountAlreadyExists(String to, String firstName) {
        String subject = "SpeedShift : vous avez déjà un compte";
        String text = "Bonjour " + (firstName == null ? "" : firstName) + ",\n\n"
            + "Une inscription vient d'être tentée avec votre adresse e-mail, mais vous avez déjà un compte SpeedShift.\n"
            + "Connectez-vous avec votre mot de passe, ou choisissez « Mot de passe oublié » sur la page de connexion pour le réinitialiser.\n\n"
            + "Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre compte n'a pas été modifié.\n\n"
            + "L'équipe SpeedShift";
        deliverInBackground(to, subject, text, "avertissement : compte déjà existant");
    }

    public void sendAccountDeleted(String to, String firstName) {
        String subject = "SpeedShift : votre compte a été supprimé";
        String text = "Bonjour " + firstName + ",\n\n"
            + "Votre compte SpeedShift a été supprimé, comme vous l'avez demandé.\n"
            + "Vos annonces, conversations, favoris, alertes et informations personnelles ont été effacés.\n\n"
            + "Si vous n'êtes pas à l'origine de cette suppression, répondez à cet e-mail.\n\n"
            + "L'équipe SpeedShift";
        deliverInBackground(to, subject, text, "confirmation de suppression de compte");
    }

    public void sendListingExpiryReminder(String to, String firstName, String listingTitle, String renewUrl) {
        String subject = "SpeedShift : votre annonce expire bientôt";
        String text = "Bonjour " + firstName + ",\n\n"
            + "Votre annonce « " + listingTitle + " » expire dans moins de 3 jours.\n"
            + "Renouvelez-la en un clic depuis « Mes annonces » : " + renewUrl + "\n\n"
            + "L'équipe SpeedShift";
        deliver(to, subject, text, "rappel d'expiration pour « " + listingTitle + " »");
    }

    private void deliverInBackground(String to, String subject, String text, String logFallback) {
        background.execute(() -> {
            try {
                deliver(to, subject, text, logFallback);
            } catch (RuntimeException exception) {
                log.error("Échec de l'envoi de l'e-mail « {} »", subject, exception);
            }
        });
    }

    private void deliver(String to, String subject, String text, String logFallback) {
        if (!brevoApiKey.isBlank() && !from.isBlank()) {
            sendWithBrevoApi(to, subject, text);
            return;
        }
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || from.isBlank()) {
            log.warn("E-mail non configuré : {} (destinataire {})", logFallback, to);
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        sender.send(message);
    }

    private void sendWithBrevoApi(String to, String subject, String text) {
        try {
            String body = mapper.writeValueAsString(Map.of(
                "sender", Map.of("name", "SpeedShift", "email", from),
                "to", List.of(Map.of("email", to)),
                "subject", subject,
                "textContent", text));
            HttpRequest request = HttpRequest.newBuilder(URI.create(BREVO_URL))
                .timeout(Duration.ofSeconds(15))
                .header("api-key", brevoApiKey)
                .header("Content-Type", "application/json")
                .header("accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 300) {
                throw new IllegalStateException("Brevo API " + response.statusCode() + " : " + response.body());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
