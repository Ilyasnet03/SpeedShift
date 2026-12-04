package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.CreateListingRequest;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Notification.NotificationType;
import com.speedshift.api.entity.User;
import com.speedshift.api.entity.User.Role;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ListingServiceTest {

    @Mock
    private ListingRepository listingRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private ListingService listingService;

    @Test
    void createsListingWithZeroRenewals() {
        User seller = user(7L, Role.CLIENT);
        CreateListingRequest request = new CreateListingRequest("Moto", "Motos", null, null, null,
            null, null, null, null, null, BigDecimal.TEN, "photo.jpg", null, null, true);
        when(listingRepository.save(any(Listing.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(userRepository.findById(seller.getId())).thenReturn(Optional.of(seller));

        listingService.createListing(request, seller);

        ArgumentCaptor<Listing> listing = ArgumentCaptor.forClass(Listing.class);
        verify(listingRepository).save(listing.capture());
        assertEquals(0, listing.getValue().getRenewalCount());
    }

    @Test
    void bulkRenewalOnlyRenewsExpiredPublicListings() {
        User seller = user(7L, Role.CLIENT);
        Listing expired = Listing.builder().id(1L).sellerId(7L).title("Moto").status("published")
            .expiresAt(LocalDateTime.now().minusDays(1)).build();
        Listing active = Listing.builder().id(2L).sellerId(7L).status("published")
            .expiresAt(LocalDateTime.now().plusDays(1)).build();
        Listing pending = Listing.builder().id(3L).sellerId(7L).status("pending")
            .expiresAt(LocalDateTime.now().minusDays(1)).build();
        when(listingRepository.findBySellerIdOrderByCreatedAtDesc(7L)).thenReturn(List.of(expired, active, pending));

        assertEquals(1, listingService.renewAllExpiredListings(seller));
        assertEquals(1, expired.getRenewalCount());
        assertEquals(0, active.getRenewalCount());
        assertEquals(0, pending.getRenewalCount());
        verify(notificationService).createNotification(eq(7L), eq(NotificationType.LISTING_RENEWED),
            any(), any(), eq(1L), isNull(), eq("/listing/1"));
    }

    @Test
    void letsOwnerDeleteTheirListing() {
        User owner = user(7L, Role.CLIENT);
        Listing listing = Listing.builder().id(11L).sellerId(owner.getId()).build();
        when(listingRepository.findById(11L)).thenReturn(Optional.of(listing));

        listingService.deleteListing(11L, owner);

        verify(listingRepository).delete(listing);
    }

    @Test
    void preventsUserDeletingAnotherUsersListing() {
        Listing listing = Listing.builder().id(11L).sellerId(7L).build();
        when(listingRepository.findById(11L)).thenReturn(Optional.of(listing));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
            () -> listingService.deleteListing(11L, user(8L, Role.CLIENT)));

        assertEquals(403, exception.getStatusCode().value());
        verify(listingRepository, never()).delete(listing);
    }

    @Test
    void letsAdministratorDeleteAnyListing() {
        Listing listing = Listing.builder().id(11L).sellerId(7L).build();
        when(listingRepository.findById(11L)).thenReturn(Optional.of(listing));

        listingService.deleteListing(11L, user(8L, Role.ADMIN));

        verify(listingRepository).delete(listing);
    }

    @Test
    void boostRequestsNotifyAdminWithSelectedDurationAndPrice() {
        User owner = user(7L, Role.CLIENT);
        Listing listing = Listing.builder().id(11L).sellerId(7L).title("Moto").build();
        when(listingRepository.findById(11L)).thenReturn(Optional.of(listing));
        when(userRepository.findByRoleOrderByCreatedAtDesc(Role.ADMIN)).thenReturn(List.of(user(1L, Role.ADMIN)));

        listingService.requestBoost(11L, owner, 7);
        listingService.requestBoost(11L, owner, 15);
        listingService.requestBoost(11L, owner, 30);

        ArgumentCaptor<String> message = ArgumentCaptor.forClass(String.class);
        verify(notificationService, times(3)).createNotification(eq(1L), eq(NotificationType.SYSTEM_ANNOUNCEMENT),
            eq("Demande de Boost"), message.capture(), eq(11L), eq(7L), eq("/listing/11"));
        assertEquals(List.of(
            "Test User (null) demande un Boost 20 DH pour 7 jours pour l'annonce #11 « Moto ».",
            "Test User (null) demande un Boost 30 DH pour 15 jours pour l'annonce #11 « Moto ».",
            "Test User (null) demande un Boost 40 DH pour 30 jours pour l'annonce #11 « Moto »."
        ), message.getAllValues());
    }

    @Test
    void boostRequestRejectsInvalidDurationWithoutNotifyingAdmin() {
        User owner = user(7L, Role.CLIENT);
        when(listingRepository.findById(11L)).thenReturn(Optional.of(Listing.builder().id(11L).sellerId(7L).build()));

        assertEquals(400, assertThrows(ResponseStatusException.class,
            () -> listingService.requestBoost(11L, owner, 14)).getStatusCode().value());
        assertEquals(400, assertThrows(ResponseStatusException.class,
            () -> listingService.requestBoost(11L, owner, null)).getStatusCode().value());
        verify(userRepository, never()).findByRoleOrderByCreatedAtDesc(Role.ADMIN);
    }

    private User user(Long id, Role role) {
        return User.builder()
            .id(id)
            .email("user" + id + "@example.com")
            .firstName("Test")
            .lastName("User")
            .role(role)
            .enabled(true)
            .build();
    }
}
