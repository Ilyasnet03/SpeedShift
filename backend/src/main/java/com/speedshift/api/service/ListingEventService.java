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
import com.speedshift.api.repository.ListingViewScheduleRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.persistence.EntityManager;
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
    private final ListingViewScheduleRepository schedules;
    private final ListingViewScheduleService scheduleService;
    private final EntityManager entityManager;

    public ListingEventService(ListingEventRepository eventRepository, ListingRepository listingRepository, ConversationRepository conversationRepository,
                               UserRepository userRepository, AuditService auditService, ListingViewScheduleRepository schedules,
                               ListingViewScheduleService scheduleService, EntityManager entityManager) {
        this.eventRepository = eventRepository;
        this.listingRepository = listingRepository;
        this.conversationRepository = conversationRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.schedules = schedules;
        this.scheduleService = scheduleService;
        this.entityManager = entityManager;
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
        Instant now = Instant.now();
        for (Long listingId : schedules.findActiveListingIdsBySeller(seller.getId())) {
            scheduleService.advance(listingId, now);
        }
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
        int multiplier = viewMultiplier(seller);
        return listings.stream().map(listing -> {
            Long id = listing.getId();
            Map<String, Long> byType = counts.getOrDefault(id, Map.of());
            return new ListingStats(id, byType.getOrDefault("VIEW", 0L) * multiplier + listing.getViewAdjustment(), byType.getOrDefault("WHATSAPP", 0L),
                byType.getOrDefault("CALL", 0L), byType.getOrDefault("SHARE", 0L), conversations.getOrDefault(id, 0L));
        }).toList();
    }

    public AdminListingStats statsForListing(Long listingId) {
        scheduleService.advance(listingId, Instant.now());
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
        User seller = listing.getSellerId() == null ? null : userRepository.findById(listing.getSellerId()).orElse(null);
        int multiplier = viewMultiplier(seller);
        return new AdminListingStats(listingId, realViews * multiplier + listing.getViewAdjustment(), realViews, multiplier, listing.getViewAdjustment(), byType.getOrDefault("WHATSAPP", 0L),
            byType.getOrDefault("CALL", 0L), byType.getOrDefault("SHARE", 0L), conversations);
    }

    /** Vues affichées = vues réelles × 3 pour tous les vendeurs, abonnés compris (un abonnement ne fait jamais baisser le compteur). */
    static int viewMultiplier(User seller) {
        return seller != null ? 3 : 1;
    }

    @Transactional
    public void addViewAdjustment(Long listingId, int amount, User actor) {
        if (amount < 1 || amount > 1_000_000) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Le nombre doit être compris entre 1 et 1 000 000.");
        }
        Listing listing = listingRepository.findLockedById(listingId)
            .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Annonce introuvable."));
        long reserved = schedules.findById(listingId).map(schedule -> schedule.getAmount() - schedule.getAdded()).orElse(0L);
        if (listingRepository.addViewAdjustment(listingId, amount, Integer.MAX_VALUE - (long) amount - reserved) != 1) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "La limite d'ajustement est atteinte.");
        }
        entityManager.refresh(listing);
        auditService.log(actor, "LISTING_VIEWS_ADJUSTED", "LISTING", listingId, "Ajustement : +" + amount);
    }

    private void save(Long listingId, String type) {
        eventRepository.save(ListingEvent.builder().listingId(listingId).eventType(type).createdAt(LocalDateTime.now()).build());
    }
}
