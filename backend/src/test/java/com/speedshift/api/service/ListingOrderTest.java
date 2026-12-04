package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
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
        when(repository.findAll()).thenReturn(all);
        when(repository.findById(1L)).thenReturn(Optional.of(published));
        when(repository.findById(4L)).thenReturn(Optional.of(pending));
        when(repository.findBySellerIdOrderByCreatedAtDesc(3L)).thenReturn(all);
        ListingService service = new ListingService(repository, users, mock(NotificationService.class));

        assertEquals(List.of(1L, 2L, 3L), service.getListings(null, null, null, "newest").stream().map(item -> item.id()).toList());
        assertEquals(List.of(1L, 2L, 3L), service.getHomePage().latest().stream().map(item -> item.id()).toList());
        assertEquals(List.of(1L), service.getHomePage().featured().stream().map(item -> item.id()).toList());
        assertEquals(List.of(1L, 2L, 3L), service.publicListingsBySeller(3L).stream().map(item -> item.id()).toList());
        assertNull(service.getListings(null, null, null, "newest").get(0).expiresAt());
        assertEquals(1L, service.getListingById(1L).id());
        assertThrows(IllegalArgumentException.class, () -> service.getListingById(4L));
    }

    @Test
    void newestSortOrdersAllVisibleListingsByCreationDate() {
        ListingRepository repository = mock(ListingRepository.class);
        Listing oldest = Listing.builder().id(1L).status("published").createdAt(LocalDateTime.of(2024, 1, 1, 0, 0)).build();
        Listing newest = Listing.builder().id(2L).status("published").createdAt(LocalDateTime.of(2026, 1, 1, 0, 0)).build();
        Listing middle = Listing.builder().id(3L).status("published").createdAt(LocalDateTime.of(2025, 1, 1, 0, 0)).build();
        when(repository.findAll()).thenReturn(List.of(oldest, newest, middle));

        assertEquals(List.of(2L, 3L, 1L), new ListingService(repository, mock(UserRepository.class), mock(NotificationService.class)).getListings(null, null, null, "newest").stream().map(item -> item.id()).toList());
    }

    @Test
    void listingDetailUsesCurrentCertificationEvenWhenPremiumHasExpired() {
        ListingRepository repository = mock(ListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        Listing item = listing(1L, 3L, 2024, 100, 1, false);
        User seller = User.builder().id(3L).speedshiftCertified(true).premiumUntil(Instant.now().minusSeconds(1)).build();
        when(repository.findById(1L)).thenReturn(Optional.of(item));
        when(users.findById(3L)).thenReturn(Optional.of(seller));

        var detail = new ListingService(repository, users, mock(NotificationService.class)).getListingById(1L);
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
        when(repository.findAll()).thenReturn(List.of(item));
        when(users.findAllById(any())).thenReturn(List.of(seller));
        ListingService service = new ListingService(repository, users, mock(NotificationService.class));

        assertEquals(true, service.getListingById(1L).sellerPremium());
        assertEquals(null, service.getListingById(1L).sellerSubscription());
        assertEquals(true, service.getListings(null, null, null, "newest").get(0).sellerPremium());
        assertEquals(null, service.getListings(null, null, null, "newest").get(0).sellerSubscription());
        seller.setPremiumUntil(Instant.now().plusSeconds(3600));
        assertEquals(User.SubscriptionPlan.PREMIUM, service.getListingById(1L).sellerSubscription());
        assertEquals(User.SubscriptionPlan.PREMIUM, service.getListings(null, null, null, "newest").get(0).sellerSubscription());
        seller.setProUntil(Instant.now().plusSeconds(3600));
        assertEquals(User.SubscriptionPlan.PRO, service.getListingById(1L).sellerSubscription());
        assertEquals(User.SubscriptionPlan.PRO, service.getListings(null, null, null, "newest").get(0).sellerSubscription());
        seller.setProUntil(Instant.now().minusSeconds(1));
        seller.setPremiumUntil(Instant.now().minusSeconds(1));
        assertEquals(null, service.getListingById(1L).sellerSubscription());
    }

    @Test
    void premiumSellersComeFirstForEverySortAndExpiredPremiumDoesNot() {
        ListingRepository repository = mock(ListingRepository.class);
        UserRepository users = mock(UserRepository.class);
        User premium = User.builder().id(1L).premiumUntil(Instant.now().plusSeconds(3600)).speedshiftCertified(true).build();
        User expired = User.builder().id(2L).premiumUntil(Instant.now().minusSeconds(1)).build();
        Listing boosted = listing(1L, 1L, 2020, 900, 1, false);
        Listing regular = listing(2L, 2L, 2025, 100, 100, true);
        Listing unowned = listing(3L, null, 2024, 500, 10, true);
        when(repository.findAll()).thenReturn(List.of(regular, unowned, boosted));
        when(users.findAllById(any())).thenReturn(List.of(premium, expired));
        ListingService service = new ListingService(repository, users, mock(NotificationService.class));

        for (String sort : List.of("newest", "price_asc", "price_desc", "popular", "featured")) {
            var results = service.getListings(null, null, null, sort);
            assertEquals(1L, results.get(0).id(), sort);
            assertEquals(true, results.get(0).sellerPremium());
            assertEquals(true, results.get(0).sellerCertified());
            assertEquals(false, results.stream().filter(item -> item.id().equals(2L)).findFirst().orElseThrow().sellerPremium());
        }
        assertEquals(List.of(1L, 2L, 3L), service.getListings(null, null, null, "price_asc").stream().map(item -> item.id()).toList());
        assertEquals(1L, service.getHomePage().latest().get(0).id());
        assertEquals(1L, service.getHomePage().featured().get(0).id());
    }

    private Listing listing(Long id, Long sellerId, int year, int price, int views, boolean featured) {
        return Listing.builder().id(id).sellerId(sellerId).status("published")
            .createdAt(LocalDateTime.of(year, 1, 1, 0, 0)).price(BigDecimal.valueOf(price))
            .views(views).featured(featured).build();
    }
}
