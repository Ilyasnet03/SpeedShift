package com.speedshift.api.service;

import com.speedshift.api.dto.ProfileDtos.ProfileUpdate;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ProfileServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final ListingRepository listings = mock(ListingRepository.class);
    private final ProfileService service = new ProfileService(users, listings);

    @Test
    void updateNormalizesPhoneAndCopiesContactToListings() {
        User user = User.builder().id(7L).email("a@example.test").firstName("Old").lastName("Name").phone("+212600000000").build();
        when(users.findById(7L)).thenReturn(Optional.of(user));

        var result = service.update(user, new ProfileUpdate("  Salma ", "Bennani", "07 12-34 56 78"));

        assertEquals("Salma", result.firstName());
        assertEquals("+212712345678", result.phone());
        verify(users).save(user);
        verify(listings).updateSellerContact(7L, "Salma Bennani", "+212712345678");
    }

    @Test
    void updateRejectsNonMoroccanMobile() {
        User user = User.builder().id(7L).build();
        when(users.findById(7L)).thenReturn(Optional.of(user));

        assertThrows(ResponseStatusException.class, () -> service.update(user, new ProfileUpdate("A", "B", "0522123456")));
        verify(users, never()).save(any());
        verify(listings, never()).updateSellerContact(any(), any(), any());
    }

    @Test
    void phoneHelperAcceptsCommonFormats() {
        assertTrue(PhoneNumbers.isMoroccanMobile("0612345678"));
        assertTrue(PhoneNumbers.isMoroccanMobile("+212 6 12 34 56 78"));
        assertTrue(PhoneNumbers.isMoroccanMobile("00212712345678"));
        assertFalse(PhoneNumbers.isMoroccanMobile("061234567"));
        assertEquals("+212612345678", PhoneNumbers.normalizeMoroccan("00212 612345678"));
    }
}
