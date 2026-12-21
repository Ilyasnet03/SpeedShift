package com.speedshift.api.service;

import com.speedshift.api.dto.ListingDtos.ListingResponse;
import com.speedshift.api.entity.DealerStore;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.DealerStoreRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Service
public class DealerStoreService {
    public static final double PRO_PRICE = SubscriptionPlans.monthlyPrice(User.SubscriptionPlan.PRO);

    private final DealerStoreRepository stores;
    private final UserRepository users;
    private final ListingService listings;

    public DealerStoreService(DealerStoreRepository stores, UserRepository users, ListingService listings) {
        this.stores = stores;
        this.users = users;
        this.listings = listings;
    }

    public record StoreRequest(
        @NotBlank @Size(max = 120) String name,
        @Size(max = 1000) String logo,
        @NotBlank @Size(max = 50) String phone,
        @NotBlank @Size(max = 120) String city,
        @Size(max = 255) String address,
        @Size(max = 2000) String description
    ) {}

    public record StoreResponse(Long id, Long ownerId, String name, String logo, String phone, String city,
        String address, String description) {}

    /** plan : PRO ou PRO_PLUS (niveau enregistré), listingLimit null = illimité. */
    public record ProStatus(boolean pro, Instant proUntil, double price, StoreResponse store,
        User.SubscriptionPlan plan, Integer listingLimit, long activeListings) {}

    public record PublicStore(StoreResponse store, boolean pro, List<ListingResponse> listings) {}

    public ProStatus status(User user) {
        User current = users.findById(user.getId()).orElse(user);
        StoreResponse store = stores.findByOwnerId(current.getId()).map(this::toResponse).orElse(null);
        boolean pro = current.getProUntil() != null && current.getProUntil().isAfter(Instant.now());
        User.SubscriptionPlan plan = current.getProPlan() == User.SubscriptionPlan.PRO_PLUS ? User.SubscriptionPlan.PRO_PLUS : User.SubscriptionPlan.PRO;
        return new ProStatus(pro, current.getProUntil(), SubscriptionPlans.monthlyPrice(plan), store, plan,
            SubscriptionPlans.listingLimit(current, Instant.now()), listings.activeListingCount(current.getId()));
    }

    @Transactional
    public StoreResponse save(User user, StoreRequest request) {
        User current = users.findById(user.getId()).orElse(user);
        if (current.getProUntil() == null || !current.getProUntil().isAfter(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Un abonnement Pro actif est requis pour gérer une boutique.");
        }
        DealerStore store = stores.findByOwnerId(current.getId()).orElseGet(() -> {
            DealerStore created = new DealerStore();
            created.setOwner(current);
            return created;
        });
        store.setName(request.name().trim());
        store.setLogo(request.logo());
        store.setPhone(request.phone().trim());
        store.setCity(request.city().trim());
        store.setAddress(request.address());
        store.setDescription(request.description());
        return toResponse(stores.save(store));
    }

    public PublicStore publicStore(Long id) {
        DealerStore store = stores.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Boutique introuvable."));
        User owner = store.getOwner();
        boolean pro = owner.getProUntil() != null && owner.getProUntil().isAfter(Instant.now());
        return new PublicStore(toResponse(store), pro, listings.publicListingsBySeller(owner.getId()));
    }

    private StoreResponse toResponse(DealerStore store) {
        return new StoreResponse(store.getId(), store.getOwner().getId(), store.getName(), store.getLogo(),
            store.getPhone(), store.getCity(), store.getAddress(), store.getDescription());
    }
}
