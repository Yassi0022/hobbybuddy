package com.example.demo.controller;

import com.example.demo.model.MatchRequest;
import com.example.demo.model.Message;
import com.example.demo.model.User;
import com.example.demo.repository.CommentRepository;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.InviteTokenRepository;
import com.example.demo.repository.MatchRequestFeedbackRepository;
import com.example.demo.repository.MatchRequestRepository;
import com.example.demo.repository.MessageRepository;
import com.example.demo.repository.PasswordResetTokenRepository;
import com.example.demo.repository.PostLikeRepository;
import com.example.demo.repository.PostRepository;
import com.example.demo.repository.UserActivityRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.security.JwtUtil;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MessageControllerIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private MatchRequestRepository matchRequestRepository;

    @Autowired
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Autowired
    private CommentRepository commentRepository;

    @Autowired
    private PostLikeRepository postLikeRepository;

    @Autowired
    private PostRepository postRepository;

    @Autowired
    private MatchRequestFeedbackRepository feedbackRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private InviteTokenRepository inviteTokenRepository;

    @Autowired
    private UserActivityRepository userActivityRepository;

    @Autowired
    private org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    private final ObjectMapper om = new ObjectMapper();

    private String userAToken;
    private String userBToken;
    private Long userAId;
    private Long userBId;

    @BeforeEach
    void setUp() {
        // Clean up in FK-safe order (children first). The *IT suites share
        // one H2 database, so rows left by earlier classes (posts, invite
        // tokens, activities, ...) must go before users, or the user
        // delete fails on a foreign-key constraint.
        commentRepository.deleteAll();
        postLikeRepository.deleteAll();
        postRepository.deleteAll();
        messageRepository.deleteAll();
        feedbackRepository.deleteAll();
        matchRequestRepository.deleteAll();
        eventRepository.deleteAll();
        inviteTokenRepository.deleteAll();
        passwordResetTokenRepository.deleteAll();
        userActivityRepository.deleteAll();
        userRepository.deleteAll();

        User a = new User();
        a.setEmail("a@test.com");
        a.setPassword(passwordEncoder.encode("pass123"));
        a.setEmailVerified(true);
        a.setName("Alice");
        a = userRepository.save(a);
        userAId = a.getId();
        userAToken = jwtUtil.generateToken(a.getEmail());

        User b = new User();
        b.setEmail("b@test.com");
        b.setPassword(passwordEncoder.encode("pass456"));
        b.setEmailVerified(true);
        b.setName("Bob");
        b = userRepository.save(b);
        userBId = b.getId();
        userBToken = jwtUtil.generateToken(b.getEmail());

        // P3: messaging requires a CONFIRMED match. Establish one between A and B
        // so the messaging tests exercise the authorized path.
        MatchRequest confirmed = new MatchRequest(a, b);
        confirmed.setStatus(MatchRequest.Status.CONFIRMED);
        matchRequestRepository.save(confirmed);
    }

    // ── GET /api/messages/{user1}/{user2} ──

    // 1. Participant A can read conversation
    @Test
    void getConversationAsParticipantA() throws Exception {
        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0));
    }

    // 2. Participant B can read conversation
    @Test
    void getConversationAsParticipantB() throws Exception {
        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    // 3. Non-participant cannot read conversation -> 403
    @Test
    void getConversationForbiddenForNonParticipant() throws Exception {
        User c = new User();
        c.setEmail("c@test.com");
        c.setPassword(passwordEncoder.encode("pass789"));
        c.setEmailVerified(true);
        c.setName("Charlie");
        c = userRepository.save(c);
        String userCToken = jwtUtil.generateToken(c.getEmail());

        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId)
                        .header("Authorization", "Bearer " + userCToken))
                .andExpect(status().isForbidden());
    }

    // 4. Unauthenticated -> 401
    @Test
    void getConversationUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId))
                .andExpect(status().isUnauthorized());
    }

    // 5. After sending a message, conversation includes it
    @Test
    void getConversationAfterSendingMessage() throws Exception {
        // A sends a message to B
        String body = "{\"receiverId\": " + userBId + ", \"content\": \"Hello Bob!\"}";
        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());

        // A reads the conversation — should see 1 message
        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].content").value("Hello Bob!"))
                .andExpect(jsonPath("$[0].senderId").value(userAId.intValue()))
                .andExpect(jsonPath("$[0].receiverId").value(userBId.intValue()));
    }

    // ── POST /api/messages ──

    // 6. Authenticated send -> 201 with saved message
    @Test
    void sendMessageSuccess() throws Exception {
        String body = "{\"receiverId\": " + userBId + ", \"content\": \"Hey there!\"}";

        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.senderId").value(userAId.intValue()))
                .andExpect(jsonPath("$.receiverId").value(userBId.intValue()))
                .andExpect(jsonPath("$.content").value("Hey there!"))
                .andExpect(jsonPath("$.timestamp").isString());
    }

    // 7. Unauthenticated send -> 401
    @Test
    void sendMessageUnauthenticated() throws Exception {
        String body = "{\"receiverId\": " + userBId + ", \"content\": \"Hey\"}";

        mockMvc.perform(post("/api/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
    }

    // 8. Send to self -> 400
    @Test
    void sendMessageToSelf() throws Exception {
        String body = "{\"receiverId\": " + userAId + ", \"content\": \"To myself\"}";

        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Cannot send message to yourself"));
    }

    // 9. Send to nonexistent user -> 400
    @Test
    void sendMessageToNonexistentUser() throws Exception {
        String body = "{\"receiverId\": 99999, \"content\": \"To no one\"}";

        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Receiver not found"));
    }

    // 10. Send with null receiver -> 400
    @Test
    void sendMessageNullReceiver() throws Exception {
        String body = "{\"content\": \"No receiver\"}";

        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Receiver ID is required"));
    }

    // 11. Sender is derived from auth, not from client input
    @Test
    void senderDerivedFromAuthNotClientInput() throws Exception {
        // Try to spoof senderId as userB, but authenticated as userA
        String body = "{\"receiverId\": " + userBId + ", \"content\": \"Spoofed\", \"senderId\": " + userBId + "}";

        mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.senderId").value(userAId.intValue()));
    }

    // 12. Conversation is ordered by id (insertion order)
    @Test
    void conversationOrderedById() throws Exception {
        // Send 3 messages
        for (int i = 1; i <= 3; i++) {
            String body = "{\"receiverId\": " + userBId + ", \"content\": \"Message " + i + "\"}";
            mockMvc.perform(post("/api/messages")
                            .header("Authorization", "Bearer " + userAToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isOk());
        }

        // Read conversation — should be ordered
        mockMvc.perform(get("/api/messages/{user1}/{user2}", userAId, userBId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].content").value("Message 1"))
                .andExpect(jsonPath("$[1].content").value("Message 2"))
                .andExpect(jsonPath("$[2].content").value("Message 3"));
    }

    // ── POST /api/messages/{id}/read (read receipts, Tranche 2) ──

    private Long sendMessageAsA(String content) throws Exception {
        String body = "{\"receiverId\": " + userBId + ", \"content\": \"" + content + "\"}";
        var result = mockMvc.perform(post("/api/messages")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        return om.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    // 13. Receiver can mark a message as read -> readAt is set
    @Test
    void readReceiptSuccess() throws Exception {
        Long messageId = sendMessageAsA("Read me please");

        mockMvc.perform(post("/api/messages/{id}/read", messageId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readAt").isString());

        Message stored = messageRepository.findById(messageId).orElseThrow();
        org.junit.jupiter.api.Assertions.assertNotNull(stored.getReadAt());
    }

    // 14. Sender cannot mark their own message as read -> 403
    @Test
    void readReceiptForbiddenForSender() throws Exception {
        Long messageId = sendMessageAsA("Don't mark me");

        mockMvc.perform(post("/api/messages/{id}/read", messageId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isForbidden());
    }

    // 15. Unauthenticated read -> 401
    @Test
    void readReceiptUnauthenticated() throws Exception {
        Long messageId = sendMessageAsA("Secret");

        mockMvc.perform(post("/api/messages/{id}/read", messageId))
                .andExpect(status().isUnauthorized());
    }

    // 16. Read of a nonexistent message -> 404
    @Test
    void readReceiptNotFound() throws Exception {
        mockMvc.perform(post("/api/messages/{id}/read", 999999L)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound());
    }

    // 17. Mark whole conversation as read -> counts rows, second call marks 0
    @Test
    void markConversationAsRead() throws Exception {
        sendMessageAsA("One");
        sendMessageAsA("Two");

        mockMvc.perform(post("/api/messages/{user1}/{user2}/read", userAId, userBId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.marked").value(2));

        mockMvc.perform(post("/api/messages/{user1}/{user2}/read", userAId, userBId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.marked").value(0));
    }

    // 18. Inbox unreadCount drops to 0 after marking as read
    @Test
    void conversationsUnreadCount() throws Exception {
        sendMessageAsA("Hello unread");

        mockMvc.perform(get("/api/messages/conversations")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].unreadCount").value(1));

        mockMvc.perform(post("/api/messages/{user1}/{user2}/read", userAId, userBId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/messages/conversations")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].unreadCount").value(0));
    }

    // ── POST /api/messages/attachment (Tranche 2, honest 501) ──

    // 19. Unauthenticated attachment upload -> 401
    @Test
    void attachmentUnauthenticated() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart("/api/messages/attachment")
                        .file(new org.springframework.mock.web.MockMultipartFile(
                                "file", "photo.png", "image/png", "fake-png".getBytes()))
                        .param("receiverId", String.valueOf(userBId)))
                .andExpect(status().isUnauthorized());
    }

    // 20. Attachment to a non-match -> 403
    @Test
    void attachmentForbiddenForNonMatch() throws Exception {
        User c = new User();
        c.setEmail("c2@test.com");
        c.setPassword(passwordEncoder.encode("pass789"));
        c.setEmailVerified(true);
        c.setName("Charlie");
        c = userRepository.save(c);
        String userCToken = jwtUtil.generateToken(c.getEmail());

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart("/api/messages/attachment")
                        .file(new org.springframework.mock.web.MockMultipartFile(
                                "file", "photo.png", "image/png", "fake-png".getBytes()))
                        .param("receiverId", String.valueOf(userBId))
                        .header("Authorization", "Bearer " + userCToken))
                .andExpect(status().isForbidden());
    }

    // 21. Valid attachment with a confirmed match -> 200, saved IMAGE
    // message carrying the (stub) Cloudinary URL. The test profile's
    // CloudinaryServiceStub stands in for the real SDK — no network.
    @Test
    void attachmentValidUploadsAndSavesImageMessage() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart("/api/messages/attachment")
                        .file(new org.springframework.mock.web.MockMultipartFile(
                                "file", "photo.png", "image/png", "fake-png".getBytes()))
                        .param("receiverId", String.valueOf(userBId))
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messageType").value("IMAGE"))
                .andExpect(jsonPath("$.attachmentUrl").value("https://example.com/photo.png"))
                .andExpect(jsonPath("$.attachmentName").value("photo.png"))
                .andExpect(jsonPath("$.senderId").value(userAId.intValue()))
                .andExpect(jsonPath("$.receiverId").value(userBId.intValue()));
    }

    // 21b. Valid PDF attachment -> 200, saved FILE message
    @Test
    void attachmentPdfSavesFileMessage() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart("/api/messages/attachment")
                        .file(new org.springframework.mock.web.MockMultipartFile(
                                "file", "doc.pdf", "application/pdf", "%PDF".getBytes()))
                        .param("receiverId", String.valueOf(userBId))
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messageType").value("FILE"))
                .andExpect(jsonPath("$.attachmentUrl").value("https://example.com/doc.pdf"));
    }

    // 22. Disallowed file type -> 400, before any storage attempt
    @Test
    void attachmentInvalidTypeRejected() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart("/api/messages/attachment")
                        .file(new org.springframework.mock.web.MockMultipartFile(
                                "file", "run.exe", "application/octet-stream", "MZ".getBytes()))
                        .param("receiverId", String.valueOf(userBId))
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isBadRequest());
    }
}
