package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingSearchRepository;
import com.speedshift.api.repository.UserRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

/** Règles de visibilité et badges ; le tri et la pagination du catalogue sont testés dans ListingSearchIntegrationTest. */
class ListingOrderTest {
    @Test
    void pastExpiryDoesNotHidePublicListingsOrExposeModeratedOnes() {
        ListingRepository repository = mock(ListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        Listing published = listing(1L, 3L, 2024, 100, 1, true);
        Listing reserved = listing(2L, 3L, 2023, 100, 1, false);
        Listing sold = listing(3L, 3L, 2022, 100, 1, false);
        Listing pending = listing(4L, 3L, 2021, 100, 1, false);
        Listing archived = listing(5L, 3L, 2020, 100, 1, false);
        reserved.setStatus("reserved");
        sold.setStatus("sold");
        pending.setStatus("pending");
        archived.setStatus("archived");
        List<Listing> all = List.of(published, reserved, sold, pending, archived);
        all.forEach(item -> item.setExpiresAt(LocalDateTime.now().minusDays(1)));
        when(repository.findById(1L)).thenReturn(Optional.of(published));
        when(repository.findById(4L)).thenReturn(Optional.of(pending));
        when(repository.findBySellerIdOrderByCreatedAtDesc(3L)).thenReturn(all);
        ListingService service = new ListingService(repository, users, mock(NotificationService.class), mock(ListingSearchRepository.class));

        assertEquals(List.of(1L, 2L, 3L), service.publicListingsBySeller(3L).stream().map(item -> item.id()).toList());
        assertNull(service.publicListingsBySeller(3L).get(0).expiresAt());
        assertEquals(1L, service.getListingById(1L).id());
        var missing = assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> service.getListingById(4L));
        assertEquals(404, missing.getStatusCode().value());
    }

    @Test
    void listingDetailUsesCurrentCertificationEvenWhenPremiumHasExpired() {
        ListingRepository repository = mock(ListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        Listing item = listing(1L, 3L, 2024, 100, 1, false);
        User seller = User.builder().id(3L).speedshiftCertified(true).premiumUntil(Instant.now().minusSeconds(1)).build();
        when(repository.findById(1L)).thenReturn(Optional.of(item));
        when(users.findById(3L)).thenReturn(Optional.of(seller));

        var detail = new ListingService(repository, users, mock(NotificationService.class), mock(ListingSearchRepository.class)).getListingById(1L);
        assertEquals(true, detail.sellerCertified());
        assertEquals(false, detail.sellerPremium());
    }

    @Test
    void subscriptionBadgeReflectsTheSellerNotAnIndividualBoost() {
        ListingRepository repository = mock(ListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        Listing item = listing(1L, 3L, 2024, 100, 1, false);
        item.setBoostedUntil(Instant.now().plusSeconds(3600));
        User seller = User.builder().id(3L).build();
        when(repository.findById(1L)).thenReturn(Optional.of(item));
        when(users.findById(3L)).thenReturn(Optional.of(seller));
        ListingService service = new ListingService(repository, users, mock(NotificationService.class), mock(ListingSearchRepository.class));

        assertEquals(true, service.getListingById(1L).sellerPremium());
        assertEquals(null, service.getListingById(1L).sellerSubscription());
        seller.setPremiumUntil(Instant.now().plusSeconds(3600));
        assertEquals(User.SubscriptionPlan.PREMIUM, service.getListingById(1L).sellerSubscription());
        seller.setProUntil(Instant.now().plusSeconds(3600));
        assertEquals(User.SubscriptionPlan.PRO, service.getListingById(1L).sellerSubscription());
        seller.setProUntil(Instant.now().minusSeconds(1));
        seller.setPremiumUntil(Instant.now().minusSeconds(1));
        assertEquals(null, service.getListingById(1L).sellerSubscription());
    }

    private Listing listing(Long id, Long sellerId, int year, int price, int views, boolean featured) {
        return Listing.builder().id(id).sellerId(sellerId).status("published")
            .createdAt(LocalDateTime.of(year, 1, 1, 0, 0)).price(BigDecimal.valueOf(price))
            .views(views).featured(featured).build();
    }
}
