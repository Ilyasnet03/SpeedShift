package com.speedshift.api.service;

import com.speedshift.api.dto.FeatureDtos.ReviewItem;
import com.speedshift.api.dto.FeatureDtos.ReviewRequest;
import com.speedshift.api.dto.FeatureDtos.ReviewsResponse;
import com.speedshift.api.entity.RentalAgency;
import com.speedshift.api.entity.RentalEvent;
import com.speedshift.api.entity.SellerReview;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.RentalAgencyRepository;
import com.speedshift.api.repository.RentalEventRepository;
import com.speedshift.api.repository.SellerReviewRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Avis sur les vendeurs et sur les agences de location.
 *
 * Un avis sur une agence est rattaché au compte de son propriétaire (même table que les vendeurs).
 * On ne peut noter que quelqu'un qu'on a vraiment contacté depuis SpeedShift : par la messagerie pour
 * un vendeur, par WhatsApp, appel ou e-mail pour une agence. Sans cela, n'importe qui (ou une série de
 * faux comptes) pourrait noter un vendeur qu'il ne connaît pas. Un avis déjà publié reste modifiable.
 */
@Service
public class ReviewService {

    private final SellerReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final ListingRepository listingRepository;
    private final ConversationRepository conversationRepository;
    private final RentalAgencyRepository agencyRepository;
    private final RentalEventRepository rentalEventRepository;

    public ReviewService(SellerReviewRepository reviewRepository, UserRepository userRepository, ListingRepository listingRepository,
                         ConversationRepository conversationRepository, RentalAgencyRepository agencyRepository,
                         RentalEventRepository rentalEventRepository) {
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.listingRepository = listingRepository;
        this.conversationRepository = conversationRepository;
        this.agencyRepository = agencyRepository;
        this.rentalEventRepository = rentalEventRepository;
    }

    public ReviewsResponse getReviews(Long sellerId, User viewer) {
        List<SellerReview> reviews = reviewRepository.findBySellerIdOrderByCreatedAtDesc(sellerId);
        Map<Long, User> reviewers = userRepository.findAllById(reviews.stream().map(SellerReview::getReviewerId).toList())
            .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        List<ReviewItem> items = reviews.stream()
            .map(review -> new ReviewItem(
                review.getId(),
                displayName(reviewers.get(review.getReviewerId())),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt(),
                viewer != null && viewer.getId().equals(review.getReviewerId())))
            .toList();
        Double average = reviews.isEmpty() ? null
            : BigDecimal.valueOf(reviews.stream().mapToInt(SellerReview::getRating).average().orElse(0))
                .setScale(1, RoundingMode.HALF_UP).doubleValue();
        boolean canReview = viewer != null && !viewer.getId().equals(sellerId)
            && (items.stream().anyMatch(ReviewItem::mine) || hasContacted(viewer.getId(), sellerId));
        return new ReviewsResponse(average, reviews.size(), items, canReview);
    }

    @Transactional
    public ReviewsResponse saveReview(Long sellerId, ReviewRequest request, User reviewer) {
        if (reviewer.getId().equals(sellerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas vous noter vous-même.");
        }
        if (!userRepository.existsById(sellerId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vendeur introuvable.");
        }
        LocalDateTime now = LocalDateTime.now();
        String comment = request.comment() == null || request.comment().isBlank() ? null : request.comment().trim();
        Optional<SellerReview> existing = reviewRepository.findBySellerIdAndReviewerId(sellerId, reviewer.getId());
        if (existing.isEmpty() && !hasContacted(reviewer.getId(), sellerId)) {
            String message = agencyRepository.findByOwnerId(sellerId).isPresent()
                ? "Contactez d'abord cette agence depuis SpeedShift (WhatsApp, appel ou e-mail) pour pouvoir lui laisser un avis."
                : "Contactez d'abord ce vendeur par la messagerie SpeedShift pour pouvoir lui laisser un avis.";
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, message);
        }
        SellerReview review = existing
            .orElseGet(() -> SellerReview.builder().sellerId(sellerId).reviewerId(reviewer.getId()).createdAt(now).build());
        review.setRating(request.rating());
        review.setComment(comment);
        review.setUpdatedAt(now);
        reviewRepository.save(review);
        refreshListingRating(sellerId);
        return getReviews(sellerId, reviewer);
    }

    @Transactional
    public ReviewsResponse deleteReview(Long sellerId, User reviewer) {
        reviewRepository.findBySellerIdAndReviewerId(sellerId, reviewer.getId()).ifPresent(reviewRepository::delete);
        refreshListingRating(sellerId);
        return getReviews(sellerId, reviewer);
    }

    /* Agences : mêmes avis, adressés par l'identifiant public de l'agence. */

    public ReviewsResponse getAgencyReviews(Long agencyId, User viewer) {
        return getReviews(agencyOwnerId(agencyId), viewer);
    }

    @Transactional
    public ReviewsResponse saveAgencyReview(Long agencyId, ReviewRequest request, User reviewer) {
        return saveReview(agencyOwnerId(agencyId), request, reviewer);
    }

    @Transactional
    public ReviewsResponse deleteAgencyReview(Long agencyId, User reviewer) {
        return deleteReview(agencyOwnerId(agencyId), reviewer);
    }

    /** Propriétaire d'une agence visible publiquement (mêmes règles que sa vitrine). */
    private Long agencyOwnerId(Long agencyId) {
        return agencyRepository.findById(agencyId)
            .map(RentalAgency::getOwner)
            .filter(owner -> owner.isEnabled() && owner.getRole() == User.Role.AGENCY)
            .map(User::getId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Agence introuvable."));
    }

    /** Contact préalable : conversation avec le vendeur, ou WhatsApp / appel / e-mail vers son agence. */
    private boolean hasContacted(Long reviewerId, Long sellerId) {
        if (conversationRepository.existsByBuyerIdAndSellerId(reviewerId, sellerId)) return true;
        return agencyRepository.findByOwnerId(sellerId)
            .map(agency -> rentalEventRepository.existsByUserIdAndAgencyIdAndTypeIn(reviewerId, agency.getId(), RentalEvent.Type.CONTACTS))
            .orElse(false);
    }

    private void refreshListingRating(Long sellerId) {
        Double average = reviewRepository.averageRating(sellerId);
        listingRepository.updateSellerRating(sellerId,
            BigDecimal.valueOf(average == null ? 0 : average).setScale(1, RoundingMode.HALF_UP));
    }

    private String displayName(User user) {
        if (user == null) return "Utilisateur";
        String last = user.getLastName() == null || user.getLastName().isBlank() ? "" : " " + user.getLastName().charAt(0) + ".";
        return user.getFirstName() + last;
    }
}
