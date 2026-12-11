package com.speedshift.api.service;

import com.speedshift.api.dto.FeatureDtos.ListingStats;
import com.speedshift.api.dto.AdminDtos.AdminListingStats;
import com.speedshift.api.entity.Conversation;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.ListingEvent;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingEventRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ListingEventService {

    private final ListingEventRepository eventRepository;
    private final ListingRepository listingRepository;
    private final ConversationRepository conversationRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    public ListingEventService(ListingEventRepository eventRepository, ListingRepository listingRepository, ConversationRepository conversationRepository,
                               UserRepository userRepository, AuditService auditService) {
        this.eventRepository = eventRepository;
        this.listingRepository = listingRepository;
        this.conversationRepository = conversationRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
    }

    @Transactional
    public void recordView(Long listingId, Long sellerId, User viewer) {
        if (viewer != null && viewer.getId().equals(sellerId)) return;
        save(listingId, "VIEW");
        listingRepository.incrementViews(listingId);
    }

    @Transactional
    public void record(Long listingId, String type, User actor) {
        Listing listing = listingRepository.findById(listingId).orElse(null);
        if (listing == null || (actor != null && actor.getId().equals(listing.getSellerId()))) return;
        save(listingId, type);
    }

    public List<ListingStats> statsFor(User seller) {
        List<Listing> listings = listingRepository.findBySellerIdOrderByCreatedAtDesc(seller.getId());
        List<Long> ids = listings.stream().map(Listing::getId).toList();
        if (ids.isEmpty()) return List.of();
        Map<Long, Map<String, Long>> counts = new HashMap<>();
        for (Object[] row : eventRepository.countByListingAndType(ids)) {
            counts.computeIfAbsent((Long) row[0], key -> new HashMap<>()).put((String) row[1], (Long) row[2]);
        }
        Map<Long, Long> conversations = new HashMap<>();
        for (Conversation conversation : conversationRepository.findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(-1L, seller.getId())) {
            conversations.merge(conversation.getListingId(), 1L, Long::sum);
        }
        return listings.stream().map(listing -> {
            Long id = listing.getId();
            Map<String, Long> byType = counts.getOrDefault(id, Map.of());
            return new ListingStats(id, byType.getOrDefault("VIEW", 0L) + listing.getViewAdjustment(), byType.getOrDefault("WHATSAPP", 0L),
                byType.getOrDefault("CALL", 0L), byType.getOrDefault("SHARE", 0L), conversations.getOrDefault(id, 0L));
        }).toList();
    }

    public AdminListingStats statsForListing(Long listingId) {
        Listing listing = listingRepository.findById(listingId)
            .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Annonce introuvable."));
        Map<String, Long> byType = new HashMap<>();
        for (Object[] row : eventRepository.countByListingAndType(List.of(listingId))) {
            byType.put((String) row[1], (Long) row[2]);
        }
        long conversations = listing.getSellerId() == null ? 0 : conversationRepository
            .findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(-1L, listing.getSellerId()).stream()
            .filter(item -> listingId.equals(item.getListingId())).count();
        long realViews = byType.getOrDefault("VIEW", 0L);
        return new AdminListingStats(listingId, realViews + listing.getViewAdjustment(), realViews, listing.getViewAdjustment(), byType.getOrDefault("WHATSAPP", 0L),
            byType.getOrDefault("CALL", 0L), byType.getOrDefault("SHARE", 0L), conversations);
    }

    @Transactional
    public void addViewAdjustment(Long listingId, int amount, User actor) {
        if (amount < 1 || amount > 1_000_000) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Le nombre doit être compris entre 1 et 1 000 000.");
        }
        Listing listing = listingRepository.findById(listingId)
            .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Annonce introuvable."));
        User seller = listing.getSellerId() == null ? null : userRepository.findById(listing.getSellerId()).orElse(null);
        if (seller == null || seller.getPremiumUntil() == null || !seller.getPremiumUntil().isAfter(Instant.now())) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Le vendeur doit disposer d'un abonnement Premium actif.");
        }
        if (listingRepository.addViewAdjustment(listingId, amount, Integer.MAX_VALUE - (long) amount) != 1) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "La limite d'ajustement est atteinte.");
        }
        auditService.log(actor, "LISTING_VIEWS_ADJUSTED", "LISTING", listingId, "Ajustement : +" + amount);
    }

    private void save(Long listingId, String type) {
        eventRepository.save(ListingEvent.builder().listingId(listingId).eventType(type).createdAt(LocalDateTime.now()).build());
    }
}
