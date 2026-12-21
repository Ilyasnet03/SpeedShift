package com.speedshift.api.service;

import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.Role;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import com.speedshift.api.service.ListingOptionService.ListingOption;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.eq;

@ExtendWith(MockitoExtension.class)
class ListingOptionServiceTest {

    @Mock private ListingRepository listings;
    @Mock private UserRepository users;
    @Mock private NotificationService notifications;
    @InjectMocks private ListingOptionService service;

    @Test
    void urgentExtendsFromCurrentExpiryAndCanBeRemoved() {
        Instant current = Instant.now().plus(3, ChronoUnit.DAYS);
        Listing listing = Listing.builder().id(5L).title("Moto").sellerId(9L).urgentUntil(current).build();
        when(listings.findById(5L)).thenReturn(Optional.of(listing));

        service.apply(5L, ListingOption.URGENT, null);
        assertEquals(current.plus(7, ChronoUnit.DAYS), listing.getUrgentUntil());

        service.apply(5L, ListingOption.URGENT, 0);
        assertNull(listing.getUrgentUntil());
        verify(notifications, times(1)).createNotification(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void bumpSetsTheRecencyDate() {
        Listing listing = Listing.builder().id(5L).title("Moto").build();
        when(listings.findById(5L)).thenReturn(Optional.of(listing));
        service.apply(5L, ListingOption.BUMP, null);
        assertNotNull(listing.getBumpedAt());
    }

    @Test
    void onlyTheSellerCanRequestAnOption() {
        when(listings.findById(5L)).thenReturn(Optional.of(Listing.builder().id(5L).title("Moto").sellerId(9L).build()));
        User other = User.builder().id(2L).role(Role.CLIENT).build();
        assertThrows(ResponseStatusException.class, () -> service.request(5L, other, ListingOption.SHOWCASE));
    }

    @Test
    void autoBumpSkipsListingsBumpedInTheLastDay() {
        User pro = User.builder().id(9L).role(Role.CLIENT).proUntil(Instant.now().plus(5, ChronoUnit.DAYS)).build();
        User free = User.builder().id(10L).role(Role.CLIENT).build();
        Listing fresh = Listing.builder().id(1L).sellerId(9L).createdAt(LocalDateTime.now().minusDays(5)).bumpedAt(LocalDateTime.now().minusHours(2)).build();
        when(users.findAll()).thenReturn(List.of(pro, free));
        when(listings.findOldestPublishedBySeller(eq(9L), any())).thenReturn(List.of(fresh));

        assertEquals(0, service.autoBumpProListings());

        fresh.setBumpedAt(LocalDateTime.now().minusDays(2));
        assertEquals(1, service.autoBumpProListings());
        verify(listings, never()).findOldestPublishedBySeller(eq(10L), any());
    }
}
