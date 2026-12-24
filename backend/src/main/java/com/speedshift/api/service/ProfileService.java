package com.speedshift.api.service;

import com.speedshift.api.dto.ProfileDtos.ProfileResponse;
import com.speedshift.api.dto.ProfileDtos.ProfileUpdate;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;

@Service
public class ProfileService {

    private final UserRepository userRepository;
    private final ListingRepository listingRepository;

    public ProfileService(UserRepository userRepository, ListingRepository listingRepository) {
        this.userRepository = userRepository;
        this.listingRepository = listingRepository;
    }

    @Transactional(readOnly = true)
    public ProfileResponse get(User principal) {
        return toResponse(load(principal));
    }

    /**
     * Met à jour nom et téléphone, puis recopie ces coordonnées sur les annonces du vendeur
     * (elles gardent une copie du nom et du numéro affichés aux acheteurs).
     */
    @Transactional
    public ProfileResponse update(User principal, ProfileUpdate request) {
        String firstName = request.firstName().trim();
        String lastName = request.lastName().trim();
        if (firstName.isEmpty() || lastName.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le prénom et le nom sont obligatoires.");
        }
        if (!PhoneNumbers.isMoroccanMobile(request.phone())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Numéro invalide : utilisez un mobile marocain (06… ou 07…).");
        }
        User user = load(principal);
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setPhone(PhoneNumbers.normalizeMoroccan(request.phone()));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
        listingRepository.updateSellerContact(user.getId(), (firstName + " " + lastName).trim(), user.getPhone());
        return toResponse(user);
    }

    /**
     * Invalide tous les jetons déjà émis pour ce compte. Les jetons portent une date d'émission à la seconde :
     * la limite est placée à la seconde suivante pour qu'un jeton émis dans la même seconde soit aussi révoqué.
     */
    public void revokeSessions(User principal) {
        User user = load(principal);
        user.setTokensValidAfter(java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS).plusSeconds(1));
        user.setUpdatedAt(LocalDateTime.now());
        userRepository.save(user);
    }

    private User load(User principal) {
        return userRepository.findById(principal.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compte introuvable."));
    }

    private static ProfileResponse toResponse(User user) {
        return new ProfileResponse(user.getEmail(), user.getFirstName(), user.getLastName(), user.getPhone());
    }
}
