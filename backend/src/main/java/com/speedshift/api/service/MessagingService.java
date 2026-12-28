package com.speedshift.api.service;

import com.speedshift.api.dto.FeatureDtos.ConversationDetail;
import com.speedshift.api.dto.FeatureDtos.ConversationSummary;
import com.speedshift.api.dto.FeatureDtos.MessageItem;
import com.speedshift.api.entity.Conversation;
import com.speedshift.api.entity.Listing;
import com.speedshift.api.entity.Message;
import com.speedshift.api.entity.User;
import com.speedshift.api.repository.ConversationRepository;
import com.speedshift.api.repository.ListingRepository;
import com.speedshift.api.repository.MessageRepository;
import com.speedshift.api.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MessagingService {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final ListingRepository listingRepository;
    private final UserRepository userRepository;

    /** Notifications des navigateurs (absent dans les tests unitaires qui construisent le service à la main). */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private MessagePushService push;

    public MessagingService(ConversationRepository conversationRepository, MessageRepository messageRepository,
                            ListingRepository listingRepository, UserRepository userRepository) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.listingRepository = listingRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public ConversationDetail start(Long listingId, String body, User buyer) {
        Conversation conversation = conversationWithSeller(listingId, buyer);
        addMessage(conversation, buyer, body);
        return detail(conversation, buyer);
    }

    private Conversation conversationWithSeller(Long listingId, User buyer) {
        // Seules les annonces visibles du public peuvent être contactées : un brouillon ou une annonce
        // en attente reste introuvable, même pour qui devine son identifiant.
        Listing listing = listingRepository.findById(listingId)
            .filter(item -> item.getStatus() != null
                && java.util.Set.of("published", "reserved", "sold").contains(item.getStatus().toLowerCase(java.util.Locale.ROOT)))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Annonce introuvable."));
        if (listing.getSellerId() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce vendeur ne peut pas être contacté par message.");
        }
        if (listing.getSellerId().equals(buyer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas vous écrire à vous-même.");
        }
        LocalDateTime now = LocalDateTime.now();
        return conversationRepository.findByListingIdAndBuyerId(listingId, buyer.getId())
            .orElseGet(() -> conversationRepository.save(Conversation.builder()
                .listingId(listingId).buyerId(buyer.getId()).sellerId(listing.getSellerId())
                .createdAt(now).lastMessageAt(now).build()));
    }

    /** Offre faite depuis l'annonce : ouvre la conversation avec le vendeur si elle n'existe pas. */
    @Transactional
    public ConversationDetail startOffer(Long listingId, long amount, User buyer) {
        return addOffer(conversationWithSeller(listingId, buyer), amount, buyer);
    }

    /** Offre ou contre-offre de l'un des deux participants. */
    @Transactional
    public ConversationDetail offer(Long conversationId, long amount, User sender) {
        return addOffer(participantConversation(conversationId, sender), amount, sender);
    }

    /** Seul le destinataire d'une offre en attente peut l'accepter ou la refuser. */
    @Transactional
    public ConversationDetail answerOffer(Long conversationId, Long messageId, boolean accept, User responder) {
        Conversation conversation = participantConversation(conversationId, responder);
        conversationRepository.findLockedById(conversationId);
        Message offer = messageRepository.findById(messageId)
            .filter(message -> message.getConversationId().equals(conversationId) && message.getOfferStatus() != null)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Offre introuvable."));
        if (offer.getSenderId().equals(responder.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas répondre à votre propre offre.");
        }
        if (offer.getOfferStatus() != Message.OfferStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette offre n'est plus en attente.");
        }
        if (accept) requireOnSale(conversation);
        offer.setOfferStatus(accept ? Message.OfferStatus.ACCEPTED : Message.OfferStatus.DECLINED);
        messageRepository.save(offer);
        OfferText text = accept ? OfferText.ACCEPTED : OfferText.DECLINED;
        long amount = offer.getOfferAmount().longValue();
        post(conversation, responder, Message.builder().body(text.in("fr", amount)), lang -> text.in(lang, amount));
        return detail(conversation, responder);
    }

    private ConversationDetail addOffer(Conversation conversation, long amount, User sender) {
        conversationRepository.findLockedById(conversation.getId());
        requireOnSale(conversation);
        // Une seule offre en attente par conversation : la nouvelle remplace la précédente, quel qu'en soit l'auteur.
        for (Message previous : messageRepository.findByConversationIdAndOfferStatus(conversation.getId(), Message.OfferStatus.PENDING)) {
            previous.setOfferStatus(Message.OfferStatus.REPLACED);
            messageRepository.save(previous);
        }
        post(conversation, sender, Message.builder().body(OfferText.OFFER.in("fr", amount))
            .offerAmount(java.math.BigDecimal.valueOf(amount)).offerStatus(Message.OfferStatus.PENDING), lang -> OfferText.OFFER.in(lang, amount));
        return detail(conversation, sender);
    }

    private void requireOnSale(Conversation conversation) {
        boolean onSale = listingRepository.findById(conversation.getListingId())
            .map(Listing::getStatus)
            .filter(status -> status.equalsIgnoreCase("published") || status.equalsIgnoreCase("reserved"))
            .isPresent();
        if (!onSale) throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette annonce n'est plus en vente.");
    }

    /** Textes des offres. Le français est enregistré (l'interface le traduit) ; les notifications suivent la langue de l'appareil. */
    private enum OfferText {
        OFFER("Offre : %s DH", "Offer: %s DH", "عرض: %s درهم"),
        ACCEPTED("Offre acceptée : %s DH", "Offer accepted: %s DH", "تم قبول العرض: %s درهم"),
        DECLINED("Offre refusée : %s DH", "Offer declined: %s DH", "تم رفض العرض: %s درهم");

        private final String fr;
        private final String en;
        private final String ar;

        OfferText(String fr, String en, String ar) {
            this.fr = fr;
            this.en = en;
            this.ar = ar;
        }

        String in(String lang, long amount) {
            String money = String.format(java.util.Locale.ROOT, "%,d", amount).replace(',', '\u00a0');
            return ("en".equals(lang) ? en : "ar".equals(lang) ? ar : fr).formatted(money);
        }
    }

    @Transactional
    public ConversationDetail send(Long conversationId, String body, User sender) {
        Conversation conversation = participantConversation(conversationId, sender);
        addMessage(conversation, sender, body);
        return detail(conversation, sender);
    }

    @Transactional
    public ConversationDetail open(Long conversationId, User viewer) {
        Conversation conversation = participantConversation(conversationId, viewer);
        messageRepository.markRead(conversationId, viewer.getId(), LocalDateTime.now());
        return detail(conversation, viewer);
    }

    public List<ConversationSummary> list(User user) {
        List<Conversation> conversations = conversationRepository.findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(user.getId(), user.getId());
        return summaries(conversations, user);
    }

    public long unreadCount(User user) {
        List<Conversation> conversations = conversationRepository.findByBuyerIdOrSellerIdOrderByLastMessageAtDesc(user.getId(), user.getId());
        if (conversations.isEmpty()) return 0;
        return messageRepository.unreadByConversation(conversations.stream().map(Conversation::getId).toList(), user.getId())
            .stream().mapToLong(row -> (Long) row[1]).sum();
    }

    private Conversation participantConversation(Long id, User user) {
        Conversation conversation = conversationRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation introuvable."));
        if (!user.getId().equals(conversation.getBuyerId()) && !user.getId().equals(conversation.getSellerId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation introuvable.");
        }
        return conversation;
    }

    private void addMessage(Conversation conversation, User sender, String body) {
        String text = body == null ? "" : body.trim();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le message est vide.");
        }
        post(conversation, sender, Message.builder().body(text), lang -> text);
    }

    private void post(Conversation conversation, User sender, Message.MessageBuilder message, Function<String, String> notification) {
        LocalDateTime now = LocalDateTime.now();
        messageRepository.save(message.conversationId(conversation.getId()).senderId(sender.getId()).createdAt(now).build());
        conversation.setLastMessageAt(now);
        conversationRepository.save(conversation);
        if (push != null) {
            Long recipientId = sender.getId().equals(conversation.getBuyerId()) ? conversation.getSellerId() : conversation.getBuyerId();
            push.messageSent(conversation.getId(), sender, recipientId, notification);
        }
        // Rien dans la cloche : les nouveaux messages sont signalés par le badge « Messages »
        // (compteur des conversations non lues) et par une notification du navigateur.
    }

    private ConversationDetail detail(Conversation conversation, User viewer) {
        List<MessageItem> messages = messageRepository.findByConversationIdOrderByIdAsc(conversation.getId()).stream()
            .map(message -> new MessageItem(message.getId(), message.getSenderId(), message.getBody(), message.getCreatedAt(),
                message.getSenderId().equals(viewer.getId()), message.getReadAt(),
                message.getOfferAmount(), message.getOfferStatus() == null ? null : message.getOfferStatus().name()))
            .toList();
        return new ConversationDetail(summaries(List.of(conversation), viewer).get(0), messages);
    }

    private List<ConversationSummary> summaries(List<Conversation> conversations, User viewer) {
        if (conversations.isEmpty()) return List.of();
        Map<Long, Listing> listings = listingRepository.findAllById(conversations.stream().map(Conversation::getListingId).distinct().toList())
            .stream().collect(Collectors.toMap(Listing::getId, Function.identity()));
        List<Long> otherIds = conversations.stream()
            .map(item -> item.getBuyerId().equals(viewer.getId()) ? item.getSellerId() : item.getBuyerId()).distinct().toList();
        Map<Long, User> others = userRepository.findAllById(otherIds).stream().collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, Long> unread = new HashMap<>();
        for (Object[] row : messageRepository.unreadByConversation(conversations.stream().map(Conversation::getId).toList(), viewer.getId())) {
            unread.put((Long) row[0], (Long) row[1]);
        }
        return conversations.stream().map(item -> {
            Long otherId = item.getBuyerId().equals(viewer.getId()) ? item.getSellerId() : item.getBuyerId();
            User other = others.get(otherId);
            Listing listing = listings.get(item.getListingId());
            Message last = messageRepository.findFirstByConversationIdOrderByIdDesc(item.getId());
            return new ConversationSummary(
                item.getId(), item.getListingId(),
                listing == null ? "(annonce supprimée)" : listing.getTitle(),
                other == null ? "Utilisateur" : (other.getFirstName() + " " + initial(other.getLastName())).trim(),
                last == null ? "" : last.getBody(),
                item.getLastMessageAt(),
                unread.getOrDefault(item.getId(), 0L),
                listing == null ? null : listing.getImageUrl(),
                listing == null ? null : listing.getPrice(),
                listing == null ? null : listing.getStatus(),
                listing == null,
                item.getBuyerId().equals(viewer.getId()));
        }).toList();
    }

    private String initial(String lastName) {
        return lastName == null || lastName.isBlank() ? "" : lastName.charAt(0) + ".";
    }
}
