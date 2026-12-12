package com.example.demo.controller;

import com.example.demo.model.PhotoInfo;
import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import com.example.demo.service.CloudinaryNotConfiguredException;
import com.example.demo.service.UserPhotoService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

/**
 * Unit tests for POST /api/photos: success, not-configured 501,
 * validation 400, conflict 409, unauthenticated 401.
 */
@ExtendWith(MockitoExtension.class)
class PhotoControllerTest {

    @Mock
    private UserPhotoService userPhotoService;

    @Mock
    private UserRepository userRepository;

    private PhotoController controller;
    private User user;
    private Authentication auth;

    private static MockMultipartFile png() {
        return new MockMultipartFile("file", "photo.png", "image/png", "fake-png".getBytes());
    }

    @BeforeEach
    void setUp() {
        controller = new PhotoController(userPhotoService, userRepository);
        user = new User();
        user.setId(7L);
        user.setEmail("demo@test.com");
        auth = new UsernamePasswordAuthenticationToken("demo@test.com", null, List.of());
    }

    @Test
    void unauthenticatedReturns401() {
        ResponseEntity<?> res = controller.uploadPhoto(png(), null, null);
        assertEquals(HttpStatus.UNAUTHORIZED, res.getStatusCode());
    }

    @Test
    void successReturns201WithUrlAndPhotos() throws IOException {
        when(userRepository.findByEmail("demo@test.com")).thenReturn(Optional.of(user));
        when(userPhotoService.addPhoto(eq(user), any(), isNull()))
                .thenReturn(new PhotoInfo("https://res.cloudinary.com/x/photo.png", "pid"));
        when(userPhotoService.currentPhotoUrls(user))
                .thenReturn(List.of("https://res.cloudinary.com/x/photo.png"));

        ResponseEntity<?> res = controller.uploadPhoto(png(), null, auth);

        assertEquals(HttpStatus.CREATED, res.getStatusCode());
        Map<?, ?> body = (Map<?, ?>) res.getBody();
        assertNotNull(body);
        assertEquals("https://res.cloudinary.com/x/photo.png", body.get("url"));
        assertEquals("pid", body.get("publicId"));
        assertEquals(List.of("https://res.cloudinary.com/x/photo.png"), body.get("photos"));
    }

    @Test
    void notConfiguredReturns501() throws IOException {
        when(userRepository.findByEmail("demo@test.com")).thenReturn(Optional.of(user));
        when(userPhotoService.addPhoto(eq(user), any(), isNull()))
                .thenThrow(new CloudinaryNotConfiguredException());

        ResponseEntity<?> res = controller.uploadPhoto(png(), null, auth);

        assertEquals(HttpStatus.NOT_IMPLEMENTED, res.getStatusCode());
    }

    @Test
    void invalidFileReturns400() throws IOException {
        when(userRepository.findByEmail("demo@test.com")).thenReturn(Optional.of(user));
        when(userPhotoService.addPhoto(eq(user), any(), isNull()))
                .thenThrow(new IllegalArgumentException("Unsupported image type: text/plain"));

        ResponseEntity<?> res = controller.uploadPhoto(png(), null, auth);

        assertEquals(HttpStatus.BAD_REQUEST, res.getStatusCode());
    }

    @Test
    void fourthPhotoReturns409() throws IOException {
        when(userRepository.findByEmail("demo@test.com")).thenReturn(Optional.of(user));
        when(userPhotoService.addPhoto(eq(user), any(), isNull()))
                .thenThrow(new IllegalStateException("Maximum of 3 photos allowed"));

        ResponseEntity<?> res = controller.uploadPhoto(png(), null, auth);

        assertEquals(HttpStatus.CONFLICT, res.getStatusCode());
    }

    @Test
    void storageFailureReturns502() throws IOException {
        when(userRepository.findByEmail("demo@test.com")).thenReturn(Optional.of(user));
        when(userPhotoService.addPhoto(eq(user), any(), isNull()))
                .thenThrow(new IOException("provider down"));

        ResponseEntity<?> res = controller.uploadPhoto(png(), null, auth);

        assertEquals(HttpStatus.BAD_GATEWAY, res.getStatusCode());
    }
}
