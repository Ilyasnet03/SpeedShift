package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.ListingViewSchedule;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingEventRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.ListingViewScheduleRepository;
import com.speedshift.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ListingEventServiceTest {
    @Mock ListingEventRepository events;
    @Mock ListingRepository listings;
    @Mock ConversationRepository conversations;
    @Mock UserRepository users;
    @Mock AuditService audit;
    @Mock ListingViewScheduleRepository schedules;
    @InjectMocks ListingEventService service;

    @Test
    void sellerStatsAddAdjustmentOnlyToTheirOwnListings() {
        User seller = User.builder().id(1L).build();
        Listing listing = Listing.builder().id(10L).sellerId(1L).viewAdjustment(30).build();
        when(listings.findBySellerIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(listing));
        when(events.countByListingAndType(List.of(10L))).thenReturn(List.<Object[]>of(new Object[]{10L, "VIEW", 5L}));
        when(conversations.findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(-1L, 1L)).thenReturn(List.of());

        assertEquals(45, service.statsFor(seller).get(0).views());
        seller.setPremiumUntil(Instant.now().plusSeconds(3600));
        assertEquals(35, service.statsFor(seller).get(0).views());
        seller.setPremiumUntil(Instant.now().minusSeconds(1));
        seller.setProUntil(Instant.now().plusSeconds(3600));
        assertEquals(35, service.statsFor(seller).get(0).views());
        seller.setProUntil(Instant.now().minusSeconds(1));
        assertEquals(45, service.statsFor(seller).get(0).views());
        verify(listings, times(4)).findBySellerIdOrderByCreatedAtDesc(1L);
    }

    @Test
    void adminAdjustmentRequiresActivePremiumAndWritesAudit() {
        User admin = User.builder().id(2L).role(User.Role.ADMIN).build();
        User seller = User.builder().id(1L).premiumUntil(Instant.now().plusSeconds(3600)).build();
        when(listings.findLockedById(10L)).thenReturn(Optional.of(Listing.builder().id(10L).sellerId(1L).build()));
        when(users.findById(1L)).thenReturn(Optional.of(seller));
        when(listings.addViewAdjustment(10L, 20, Integer.MAX_VALUE - 20L)).thenReturn(1);

        service.addViewAdjustment(10L, 20, admin);
        verify(audit).log(admin, "LISTING_VIEWS_ADJUSTED", "LISTING", 10L, "Ajustement : +20");

        seller.setPremiumUntil(Instant.now().minusSeconds(1));
        assertEquals(400, assertThrows(ResponseStatusException.class, () -> service.addViewAdjustment(10L, 20, admin)).getStatusCode().value());
        verify(listings, times(1)).addViewAdjustment(anyLong(), anyLong(), anyLong());
    }

    @Test
    void manualAdjustmentReservesSpaceForScheduledViews() {
        User seller = User.builder().id(1L).premiumUntil(Instant.now().plusSeconds(3600)).build();
        when(listings.findLockedById(10L)).thenReturn(Optional.of(Listing.builder().id(10L).sellerId(1L).build()));
        when(users.findById(1L)).thenReturn(Optional.of(seller));
        when(schedules.findById(10L)).thenReturn(Optional.of(ListingViewSchedule.builder().amount(100).added(20).build()));
        when(listings.addViewAdjustment(10L, 20, Integer.MAX_VALUE - 100L)).thenReturn(1);

        service.addViewAdjustment(10L, 20, null);
        verify(listings).addViewAdjustment(10L, 20, Integer.MAX_VALUE - 100L);
    }

    @Test
    void rejectsInvalidAmountsAndMissingListings() {
        assertEquals(400, assertThrows(ResponseStatusException.class, () -> service.addViewAdjustment(10L, 0, null)).getStatusCode().value());
        when(listings.findLockedById(10L)).thenReturn(Optional.empty());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> service.addViewAdjustment(10L, 1, null)).getStatusCode().value());
        verifyNoInteractions(audit);
    }

    @Test
    void adminStatsKeepRealViewsSeparateFromAdjustment() {
        User seller = User.builder().id(1L).build();
        when(listings.findById(10L)).thenReturn(Optional.of(Listing.builder().id(10L).sellerId(1L).viewAdjustment(30).build()));
        when(users.findById(1L)).thenReturn(Optional.of(seller));
        when(events.countByListingAndType(List.of(10L))).thenReturn(List.<Object[]>of(new Object[]{10L, "VIEW", 5L}));

        var stats = service.statsForListing(10L);
        assertEquals(5, stats.realViews());
        assertEquals(3, stats.viewMultiplier());
        assertEquals(30, stats.adjustment());
        assertEquals(45, stats.views());
        seller.setProUntil(Instant.now().plusSeconds(3600));
        var proStats = service.statsForListing(10L);
        assertEquals(1, proStats.viewMultiplier());
        assertEquals(35, proStats.views());
    }
}
