package com.speedshift.api.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.LocalDateTime;
import java.time.Instant;
import java.util.Collection;
import java.util.List;

@Entity
@Table(name = "users")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User implements UserDetails {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String password;

    @Column(nullable = false)
    private String firstName;

    @Column(nullable = false)
    private String lastName;

    private String phone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(nullable = false)
    private boolean twoFactorEnabled = false;

    @Column(nullable = false)
    private boolean emailVerified = true;

    private String verificationCode;

    private LocalDateTime verificationExpiresAt;

    private LocalDateTime verificationSentAt;

    @Column(nullable = false)
    private int verificationAttempts = 0;

    private String passwordResetCode;

    private LocalDateTime passwordResetExpiresAt;

    private LocalDateTime passwordResetSentAt;

    @Column(nullable = false)
    private int passwordResetAttempts = 0;

    private Instant premiumUntil;

    private Instant proUntil;

    /** Niveau de l'abonnement pro quand {@link #proUntil} est actif : PRO ou PRO_PLUS. */
    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "pro_plan", nullable = false, length = 20)
    private SubscriptionPlan proPlan = SubscriptionPlan.PRO;

    private Instant premiumReminderFor;

    private Instant proReminderFor;

    @Column(name = "pro_report_month", length = 7)
    private String proReportMonth;

    @Column(length = 20, unique = true)
    private String referralCode;

    private Long referredById;

    @Column(nullable = false)
    private boolean referralRewarded;

    public boolean boosted(Instant now) {
        return activeSubscription(now) != null;
    }

    public SubscriptionPlan activeSubscription(Instant now) {
        if (proUntil != null && proUntil.isAfter(now)) {
            return proPlan == SubscriptionPlan.PRO_PLUS ? SubscriptionPlan.PRO_PLUS : SubscriptionPlan.PRO;
        }
        if (premiumUntil != null && premiumUntil.isAfter(now)) return SubscriptionPlan.PREMIUM;
        return null;
    }

    @Column(nullable = false)
    private boolean speedshiftCertified;

    @Builder.Default
    @Column(nullable = false)
    private int rentalVehicleLimit = 5;

    /** Offre des agences de location, active tant que {@link #agencyPlanUntil} est dans le futur. */
    @Enumerated(EnumType.STRING)
    @Column(name = "agency_plan", length = 20)
    private AgencyPlan agencyPlan;

    @Column(name = "agency_plan_until")
    private Instant agencyPlanUntil;

    public AgencyPlan activeAgencyPlan(Instant now) {
        return agencyPlan != null && agencyPlanUntil != null && agencyPlanUntil.isAfter(now) ? agencyPlan : null;
    }

    /** Les jetons émis avant cet instant sont refusés (fixé lors d'une réinitialisation du mot de passe). */
    @Column(name = "tokens_valid_after")
    private Instant tokensValidAfter;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    public enum Role {
        CLIENT,
        AGENCY,
        ADMIN
    }

    public enum AgencyPlan {
        PRO,
        PREMIUM
    }

    public enum SubscriptionPlan {
        PREMIUM,
        PRO,
        PRO_PLUS
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
