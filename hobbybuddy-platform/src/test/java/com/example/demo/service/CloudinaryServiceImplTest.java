package com.example.demo.service;

import com.example.demo.model.PhotoInfo;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for the real Cloudinary implementation with a fake uploader
 * seam — no network, no real credentials.
 */
class CloudinaryServiceImplTest {

    private static MockMultipartFile png() {
        return new MockMultipartFile("file", "photo.png", "image/png", "fake-png".getBytes());
    }

    @Test
    void notConfiguredWhenCredentialsMissing() {
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("", "", "", null);
        assertFalse(service.isConfigured());
        assertThrows(CloudinaryNotConfiguredException.class, () -> service.upload(png(), 7L));
    }

    @Test
    void notConfiguredWhenAnyCredentialBlank() {
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("cloud", "key", "  ", null);
        assertFalse(service.isConfigured());
        assertThrows(CloudinaryNotConfiguredException.class,
                () -> service.upload(png(), 7L, "hobbybuddy/users/7/profile"));
    }

    @Test
    void uploadReturnsSecureUrlAndPublicId() throws IOException {
        AtomicReference<Map<String, Object>> seenOptions = new AtomicReference<>();
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("cloud", "key", "secret",
                (bytes, options) -> {
                    seenOptions.set(options);
                    return Map.of(
                            "secure_url", "https://res.cloudinary.com/cloud/image/upload/v1/photo.png",
                            "public_id", "hobbybuddy/users/7/profile/photo");
                });
        assertTrue(service.isConfigured());

        PhotoInfo info = service.upload(png(), 7L, "hobbybuddy/users/7/profile");

        assertEquals("https://res.cloudinary.com/cloud/image/upload/v1/photo.png", info.getUrl());
        assertEquals("hobbybuddy/users/7/profile/photo", info.getPublicId());
        assertEquals("hobbybuddy/users/7/profile", seenOptions.get().get("folder"));
        assertEquals("image", seenOptions.get().get("resource_type"));
    }

    @Test
    void pdfUploadsAsRawResource() throws IOException {
        AtomicReference<Map<String, Object>> seenOptions = new AtomicReference<>();
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("cloud", "key", "secret",
                (bytes, options) -> {
                    seenOptions.set(options);
                    return Map.of("secure_url", "https://example.com/doc.pdf", "public_id", "doc");
                });
        MockMultipartFile pdf = new MockMultipartFile(
                "file", "doc.pdf", "application/pdf", "%PDF".getBytes());

        service.upload(pdf, 7L, "hobbybuddy/users/7/chat");

        assertEquals("raw", seenOptions.get().get("resource_type"));
    }

    @Test
    void uploadWithoutUrlInResponseFailsHonestly() {
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("cloud", "key", "secret",
                (bytes, options) -> Map.of("public_id", "only-id"));
        assertThrows(IOException.class, () -> service.upload(png(), 7L));
    }

    @Test
    void emptyFileRejected() {
        CloudinaryServiceImpl service = new CloudinaryServiceImpl("cloud", "key", "secret",
                (bytes, options) -> Map.of("secure_url", "u", "public_id", "p"));
        MockMultipartFile empty = new MockMultipartFile("file", "x.png", "image/png", new byte[0]);
        assertThrows(IllegalArgumentException.class, () -> service.upload(empty, 7L));
    }
}
