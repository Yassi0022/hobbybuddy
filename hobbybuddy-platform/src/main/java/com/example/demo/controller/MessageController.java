package com.example.demo.controller;

import com.example.demo.dto.SendMessageRequest;
import com.example.demo.model.Message;
import com.example.demo.model.PhotoInfo;
import com.example.demo.model.User;
import com.example.demo.repository.MessageRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.service.CloudinaryNotConfiguredException;
import com.example.demo.service.BlockService;
import com.example.demo.service.CloudinaryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import jakarta.validation.Valid;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/messages")
public class MessageController {

    private static final Logger logger = LoggerFactory.getLogger(MessageController.class);

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MatchRequestRepository matchRequestRepository;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private CloudinaryService cloudinaryService;

    @Autowired
    private BlockService blockService;

    @Autowired
    private com.example.demo.service.NotificationService notificationService;

    /**
     * Get conversation between two users.
     * Only the two participants can read their conversation.
     */
    @GetMapping("/{user1}/{user2}")
    public ResponseEntity<?> getConversation(
            @PathVariable Long user1,
            @PathVariable Long user2,
            Authentication authentication) {

        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        // Verify authenticated user is one of the two participants
        Long currentUserId = currentUser.getId();
        if (!currentUserId.equals(user1) && !currentUserId.equals(user2)) {
            logger.warn("[Messages] User {} attempted to read conversation between {} and {}",
                    currentUserId, user1, user2);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        // Require a CONFIRMED match between the authenticated user and the other participant
        Long otherId = currentUserId.equals(user1) ? user2 : user1;
        User other = userRepository.findById(otherId).orElse(null);
        if (other == null || !matchRequestRepository.existsConfirmedMatchBetween(currentUser, other)) {
            logger.warn("[Messages] User {} attempted to read conversation with non-match {}",
                    currentUserId, otherId);
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "You can only view conversations with people you're matched with"));
        }

        List<Message> conversation = messageRepository.findConversation(user1, user2);
        return ResponseEntity.ok(conversation);
    }

    /**
     * Send a message via REST.
     * Sender is derived from the authenticated principal — never trusted from client input.
     * <p>
     * P1 item 4: binds a {@link SendMessageRequest} DTO, not the
     * {@code Message} entity. id, senderId, timestamp, messageType, readAt
     * and all attachment fields are set server-side; a client can no
     * longer forge an IMAGE/FILE type, an arbitrary timestamp, attachment
     * metadata, or an id that JPA would merge over an existing row.
     */
    @PostMapping
    public ResponseEntity<?> sendMessage(@Valid @RequestBody SendMessageRequest req, Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Authentication required"));
        }

        if (req.receiverId() == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Receiver ID is required"));
        }

        // Prevent sending to self
        if (currentUser.getId().equals(req.receiverId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Cannot send message to yourself"));
        }

        // Verify receiver exists
        if (!userRepository.existsById(req.receiverId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "Receiver not found"));
        }

        if (blockService.isBlockedBetween(currentUser.getId(), req.receiverId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "You cannot message this person"));
        }

        // Require a CONFIRMED match before allowing a message
        User receiver = userRepository.findById(req.receiverId()).orElse(null);
        if (receiver == null || !matchRequestRepository.existsConfirmedMatchBetween(currentUser, receiver)) {
            logger.warn("[Messages] User {} attempted to message non-match {}", currentUser.getId(), req.receiverId());
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "You can only message people you're matched with"));
        }

        Message message = new Message();
        message.setSenderId(currentUser.getId());
        message.setReceiverId(req.receiverId());
        message.setContent(req.content().trim());
        message.setTimestamp(java.time.LocalDateTime.now());
        message.setMessageType("TEXT");
        message.setReadAt(null);

        Message savedMessage = messageRepository.save(message);
        messagingTemplate.convertAndSend("/topic/chat/" + message.getReceiverId(), savedMessage);
        // Batch3: in-app notification (dedup per sender per day, so a chat
        // burst is one nudge) + email only if the receiver opted in.
        String senderFirst = currentUser.getName() == null ? "Un buddy"
                : currentUser.getName().trim().split("\\s+")[0];
        notificationService.notify(receiver, "message",
                senderFirst + " ti ha scritto su HobbyBuddy",
                "Apri la conversazione e rispondi quando vuoi.",
                "/messages",
                "msg:" + currentUser.getId() + ":" + receiver.getId() + ":"
                        + java.time.LocalDate.now(java.time.ZoneId.of("Europe/Rome")));
        return ResponseEntity.ok(savedMessage);
    }

    /**
     * Mark one message as read. Only the receiver can do it.
     * The updated message is broadcast to the sender's topic so their UI
     * can flip the tick from ✓ (sent) to ✓✓ (read) in real time.
     */
    /**
     * Batch3: suggested first message from a shared hobby. It is only a
     * suggestion returned to the sender — nothing is ever sent automatically;
     * the user edits/approves and presses send themselves.
     */
    @GetMapping("/suggestion/{userId}")
    public ResponseEntity<?> firstMessageSuggestion(@PathVariable Long userId, Authentication authentication) {
        User me = getAuthenticatedUser(authentication);
        if (me == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        User other = userRepository.findById(userId).orElse(null);
        if (other == null) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        java.util.Set<String> mine = hobbySet(me);
        String shared = hobbySet(other).stream().filter(mine::contains).findFirst().orElse(null);
        String first = other.getName() == null ? "" : other.getName().trim().split("\\s+")[0];
        String suggestion = shared != null
                ? "Ciao " + first + "! Ho visto che abbiamo in comune " + shared
                        + " — ti va di andare insieme a un evento a Palermo questa settimana?"
                : "Ciao " + first + "! Ho visto il tuo profilo su HobbyBuddy — "
                        + "ti va di andare insieme a un evento a Palermo questa settimana?";
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("suggestion", suggestion);
        out.put("sharedHobby", shared);
        return ResponseEntity.ok(out);
    }

    private java.util.Set<String> hobbySet(User u) {
        if (u.getHobbies() == null || u.getHobbies().isBlank()) return java.util.Set.of();
        return java.util.Arrays.stream(u.getHobbies().split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).collect(java.util.stream.Collectors.toSet());
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<?> markAsRead(@PathVariable Long id, Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        Message message = messageRepository.findById(id).orElse(null);
        if (message == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Message not found"));
        }
        if (!currentUser.getId().equals(message.getReceiverId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Only the receiver can mark a message as read"));
        }
        if (message.getReadAt() == null) {
            message.setReadAt(LocalDateTime.now());
            message = messageRepository.save(message);
            messagingTemplate.convertAndSend("/topic/chat/" + message.getSenderId(), message);
        }
        return ResponseEntity.ok(message);
    }

    /**
     * Mark a whole conversation as read (every unread message the partner
     * sent to the current user). Called when a thread is opened.
     * Returns { marked: <number of messages marked read> }.
     */
    @PostMapping("/{user1}/{user2}/read")
    public ResponseEntity<?> markConversationAsRead(
            @PathVariable Long user1,
            @PathVariable Long user2,
            Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        Long currentUserId = currentUser.getId();
        if (!currentUserId.equals(user1) && !currentUserId.equals(user2)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        Long otherId = currentUserId.equals(user1) ? user2 : user1;
        int marked = messageRepository.markConversationAsRead(currentUserId, otherId);
        return ResponseEntity.ok(Map.of("marked", marked));
    }

    /**
     * Upload an attachment for a chat message.
     *
     * Validation first (auth, confirmed match, file type/size — unchanged),
     * then the file is uploaded to Cloudinary and persisted as an
     * IMAGE/FILE message carrying the attachment URL; the saved message is
     * broadcast to the receiver and returned to the sender.
     *
     * Honest failures: when Cloudinary credentials are not configured the
     * upload throws CloudinaryNotConfiguredException and this returns 501
     * ("Attachments are not set up yet") — no message is saved and nothing
     * is pretend-uploaded. A storage-provider failure returns 502.
     */
    @PostMapping("/attachment")
    public ResponseEntity<?> uploadAttachment(
            @RequestParam("file") MultipartFile file,
            @RequestParam("receiverId") Long receiverId,
            Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Authentication required"));
        }
        if (receiverId == null || receiverId.equals(currentUser.getId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "A valid receiver is required"));
        }
        User receiver = userRepository.findById(receiverId).orElse(null);
        if (receiver == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Receiver not found"));
        }
        if (blockService.isBlockedBetween(currentUser.getId(), receiverId)
                || !matchRequestRepository.existsConfirmedMatchBetween(currentUser, receiver)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "You can only message people you're matched with"));
        }
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "No file uploaded"));
        }
        long maxBytes = 5L * 1024 * 1024;
        if (file.getSize() > maxBytes) {
            return ResponseEntity.badRequest().body(Map.of("error", "File too large — max 5 MB"));
        }
        String contentType = file.getContentType();
        boolean isImage = contentType != null && contentType.startsWith("image/");
        boolean allowed = isImage || "application/pdf".equals(contentType);
        if (!allowed) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Only images and PDF files are allowed"));
        }

        PhotoInfo uploaded;
        try {
            uploaded = cloudinaryService.upload(
                    file, currentUser.getId(),
                    "hobbybuddy/users/" + currentUser.getId() + "/chat");
        } catch (CloudinaryNotConfiguredException e) {
            return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).body(Map.of(
                    "error", "Attachments are not configured yet — photo storage is not set up. No file was saved."));
        } catch (IOException e) {
            logger.warn("[Messages] Attachment upload failed for user {}: {}",
                    currentUser.getId(), e.getClass().getSimpleName());
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "error", "Photo storage rejected the upload — please try again."));
        }

        Message message = new Message();
        message.setSenderId(currentUser.getId());
        message.setReceiverId(receiverId);
        message.setContent("");
        message.setTimestamp(LocalDateTime.now());
        message.setMessageType(isImage ? "IMAGE" : "FILE");
        message.setAttachmentUrl(uploaded.getUrl());
        message.setAttachmentName(file.getOriginalFilename());
        message.setAttachmentContentType(contentType);
        message.setAttachmentSize(file.getSize());
        message.setReadAt(null);

        Message savedMessage = messageRepository.save(message);
        messagingTemplate.convertAndSend("/topic/chat/" + receiverId, savedMessage);
        return ResponseEntity.ok(savedMessage);
    }

    /**
     * WebSocket STOMP endpoint.
     * Sender is derived from the authenticated principal via Spring Security's
     * WebSocket authentication (the user must be authenticated to connect).
     *
     * NOTE: Full WebSocket auth requires a channel interceptor that validates
     * the JWT token on STOMP CONNECT. See WebSocketSecurityConfig.
     * For now, this endpoint derives the sender from the message principal
     * set by Spring Security's built-in WebSocket authentication.
     * <p>
     * P1 item 4: the incoming STOMP payload is copied into a fresh
     * server-built {@code Message} — only receiverId and content are
     * taken from the client. A client can no longer forge id, senderId,
     * timestamp, messageType or attachment fields over the socket either.
     */
    @MessageMapping("/chat.send")
    public void handleWebSocketMessage(Message incoming, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            logger.warn("[Messages] Unauthenticated WebSocket message attempt — ignored");
            return;
        }

        User currentUser = userRepository.findByEmail(authentication.getName()).orElse(null);
        if (currentUser == null) {
            logger.warn("[Messages] WebSocket message from unknown user — ignored");
            return;
        }

        if (incoming == null || incoming.getReceiverId() == null
                || currentUser.getId().equals(incoming.getReceiverId())) {
            logger.warn("[Messages] Invalid WebSocket message from user {} — ignored", currentUser.getId());
            return;
        }

        // Require a CONFIRMED match before persisting or broadcasting
        User receiver = userRepository.findById(incoming.getReceiverId()).orElse(null);
        if (receiver == null || blockService.isBlockedBetween(currentUser.getId(), incoming.getReceiverId())
                || !matchRequestRepository.existsConfirmedMatchBetween(currentUser, receiver)) {
            logger.warn("[Messages] Blocked WebSocket message from {} to {} — no confirmed match or blocked",
                    currentUser.getId(), incoming.getReceiverId());
            return;
        }

        if (incoming.getContent() == null || incoming.getContent().trim().isEmpty()) {
            logger.warn("[Messages] Empty WebSocket message from user {} — ignored", currentUser.getId());
            return;
        }

        Message message = new Message();
        message.setSenderId(currentUser.getId());
        message.setReceiverId(incoming.getReceiverId());
        message.setContent(incoming.getContent().trim());
        message.setTimestamp(java.time.LocalDateTime.now());
        message.setMessageType("TEXT");
        message.setReadAt(null);

        Message savedMessage = messageRepository.save(message);
        messagingTemplate.convertAndSend("/topic/chat/" + message.getReceiverId(), savedMessage);
    }

    /**
     * Inbox: all distinct conversations for the current user, ordered by the
     * latest message (newest first). Only surfaces partners with a confirmed match.
     */
    @GetMapping("/conversations")
    public ResponseEntity<?> getConversations(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required"));
        }

        List<Message> all = messageRepository.findAllForUser(currentUser.getId());
        // newest-first ordering means the first message seen per partner is the latest
        Map<Long, Message> latestByPartner = new LinkedHashMap<>();
        for (Message m : all) {
            Long partnerId = m.getSenderId().equals(currentUser.getId()) ? m.getReceiverId() : m.getSenderId();
            latestByPartner.putIfAbsent(partnerId, m);
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<Long, Message> entry : latestByPartner.entrySet()) {
            Long partnerId = entry.getKey();
            Message m = entry.getValue();
            User partner = userRepository.findById(partnerId).orElse(null);
            if (partner == null) continue;
            if (!matchRequestRepository.existsConfirmedMatchBetween(currentUser, partner)) continue;

            Map<String, Object> conv = new LinkedHashMap<>();
            conv.put("partnerId", partnerId);
            conv.put("partnerName", partner.getName() != null ? partner.getName() : "");
            conv.put("partnerArchetype", partner.getArchetype() != null ? partner.getArchetype() : "");
            conv.put("partnerCity", partner.getCity() != null ? partner.getCity() : "");

            Map<String, Object> last = new LinkedHashMap<>();
            last.put("content", m.getContent());
            last.put("timestamp", m.getTimestamp() != null ? m.getTimestamp().toString() : null);
            last.put("senderId", m.getSenderId());
            last.put("messageType", m.getMessageType() != null ? m.getMessageType() : "TEXT");
            last.put("attachmentName", m.getAttachmentName());
            conv.put("lastMessage", last);
            conv.put("lastMessageAt", m.getTimestamp() != null ? m.getTimestamp().toString() : null);
            conv.put("unreadCount",
                    messageRepository.countByReceiverIdAndSenderIdAndReadAtIsNull(currentUser.getId(), partnerId));

            result.add(conv);
        }
        return ResponseEntity.ok(result);
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }
}

