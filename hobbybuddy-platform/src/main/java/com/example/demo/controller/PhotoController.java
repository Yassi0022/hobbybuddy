package com.example.demo.controller;

import com.example.demo.model.PhotoInfo;
import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import com.example.demo.service.CloudinaryNotConfiguredException;
import com.example.demo.service.UserPhotoService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Profile photo uploads.
 *
 * <p>{@code POST /api/photos} (multipart, authenticated): validates the
 * image (JPEG/PNG/WebP/GIF, ≤ 10 MB), uploads it to Cloudinary, persists
 * the URL on the user's profile ({@code photos_json}) and returns
 * {@code {url, publicId, photos}} where {@code photos} is the full
 * updated URL list. An optional {@code index} (0–2) places/replaces a
 * specific profile slot.
 *
 * <p>Honest failures: 401 unauthenticated, 400 invalid file,
 * 409 already 3 photos, 501 when Cloudinary credentials are not
 * configured (nothing is saved), 502 when the storage provider rejects
 * the upload. Uploaded files are served from Cloudinary's CDN — there is
 * deliberately no public {@code /api/photos/file/**} route on this server.
 */
@RestController
@RequestMapping("/api/photos")
public class PhotoController {

    private static final Logger logger = LoggerFactory.getLogger(PhotoController.class);

    private final UserPhotoService userPhotoService;
    private final UserRepository userRepository;

    public PhotoController(UserPhotoService userPhotoService, UserRepository userRepository) {
        this.userPhotoService = userPhotoService;
        this.userRepository = userRepository;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadPhoto(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "index", required = false) Integer index,
            Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Authentication required"));
        }
        try {
            PhotoInfo info = userPhotoService.addPhoto(currentUser, file, index);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("url", info.getUrl());
            body.put("publicId", info.getPublicId());
            body.put("photos", userPhotoService.currentPhotoUrls(currentUser));
            return ResponseEntity.status(HttpStatus.CREATED).body(body);
        } catch (CloudinaryNotConfiguredException e) {
            return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).body(Map.of(
                    "error", "Photo uploads are not configured yet — no file was saved."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IOException e) {
            logger.warn("[Photos] Upload failed for user {}: {}",
                    currentUser.getId(), e.getClass().getSimpleName());
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "error", "Photo storage rejected the upload — please try again."));
        }
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(authentication.getName()).orElse(null);
    }
}
