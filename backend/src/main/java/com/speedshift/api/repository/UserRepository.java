package com.speedshift.api.repository;

import com.speedshift.api.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.List;
import java.time.Instant;
import com.speedshift.api.entity.User.Role;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findFirstByEmail(String email);

    @Query("select u from User u where lower(u.email) = lower(:email) order by u.id")
    List<User> findAllByEmailIgnoringCase(@Param("email") String email);

    /**
     * Recherche par e-mail sans tenir compte des majuscules : « Ali@Mail.ma » et « ali@mail.ma » désignent le même compte.
     * L'égalité exacte (index unique) est essayée d'abord ; la recherche insensible à la casse ne sert qu'aux
     * adresses saisies avec une autre casse. Si d'anciens doublons existent, la correspondance exacte l'emporte.
     */
    default Optional<User> findByEmail(String email) {
        if (email == null || email.isBlank()) return Optional.empty();
        String trimmed = email.trim();
        Optional<User> exact = findFirstByEmail(trimmed);
        if (exact.isPresent()) return exact;
        return findAllByEmailIgnoringCase(trimmed).stream().findFirst();
    }
    boolean existsByEmail(String email);
    Optional<User> findByReferralCode(String referralCode);
    long countByReferredByIdAndReferralRewardedTrue(Long referredById);
    long countByReferredById(Long referredById);
    long countByRoleAndEnabled(Role role, boolean enabled);
    List<User> findByRoleOrderByCreatedAtDesc(Role role);

    @Query("select u.id from User u where " +
        "(u.premiumUntil > :now and u.premiumUntil <= :threshold and (u.premiumReminderFor is null or u.premiumReminderFor <> u.premiumUntil)) or " +
        "(u.proUntil > :now and u.proUntil <= :threshold and (u.proReminderFor is null or u.proReminderFor <> u.proUntil)) order by u.id")
    List<Long> findSubscriptionReminderCandidates(@Param("now") Instant now, @Param("threshold") Instant threshold);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);
}
