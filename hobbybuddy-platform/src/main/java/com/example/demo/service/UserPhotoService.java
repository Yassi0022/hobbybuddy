package com.example.demo.service;

import com.example.demo.model.PhotoInfo;
import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@Service
public class UserPhotoService {

    /** Profile photos per user (the profile UI has 3 slots). */
    public static final int MAX_PHOTOS = 3;

    private final CloudinaryService cloudinaryService;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${app.photo.max-size-bytes:10485760}") // default 10 MB (Cloudinary free-tier image cap)
    private long maxFileSize;

    private static final List<String> SUPPORTED_TYPES = List.of("image/jpeg", "image/png", "image/webp", "image/gif");

    public UserPhotoService(CloudinaryService cloudinaryService, UserRepository userRepository) {
        this.cloudinaryService = cloudinaryService;
        this.userRepository = userRepository;
    }

    /**
     * Validates the file, uploads it to Cloudinary, and appends the
     * resulting URL to the user's persisted photo list
     * ({@code users.photos_json}, a JSON array of URLs — the column the
     * profile/discover UI actually reads).
     *
     * <p>Note: {@code User.photoList} is {@code @Transient}; the previous
     * version of this method appended there and cleared {@code photosJson},
     * so an uploaded photo would have vanished on the next read. The URL
     * list is now read from and written back to {@code photosJson}.
     *
     * @throws IllegalArgumentException empty file, unsupported type, too big
     * @throws IllegalStateException    user already has {@link #MAX_PHOTOS} photos
     * @throws CloudinaryNotConfiguredException photo storage not configured (→ 501)
     */
    public PhotoInfo addPhoto(User user, MultipartFile file) throws IOException {
        return addPhoto(user, file, null);
    }

    /**
     * Like {@link #addPhoto(User, MultipartFile)} but places the photo at a
     * specific slot (0–2), replacing whatever was there — this is what the
     * profile UI's per-slot picker/replace does. A slot past the current
     * end simply appends (no gaps are stored).
     */
    public PhotoInfo addPhoto(User user, MultipartFile file, Integer index) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("File must not be empty");
        }
        String contentType = file.getContentType();
        if (contentType == null || !SUPPORTED_TYPES.contains(contentType.toLowerCase())) {
            throw new IllegalArgumentException("Unsupported image type: " + contentType
                    + " (allowed: JPEG, PNG, WebP, GIF)");
        }
        if (file.getSize() > maxFileSize) {
            throw new IllegalArgumentException("File exceeds max size of " + maxFileSize + " bytes");
        }
        if (index != null && (index < 0 || index >= MAX_PHOTOS)) {
            throw new IllegalArgumentException("Photo slot must be between 0 and " + (MAX_PHOTOS - 1));
        }

        List<String> urls = currentPhotoUrls(user);
        boolean replacing = index != null && index < urls.size();
        if (!replacing && urls.size() >= MAX_PHOTOS) {
            throw new IllegalStateException("Maximum of 3 photos allowed");
        }

        PhotoInfo info = cloudinaryService.upload(
                file, user.getId(), "hobbybuddy/users/" + user.getId() + "/profile");

        if (replacing) {
            urls.set(index, info.getUrl());
        } else {
            urls.add(info.getUrl());
        }
        user.setPhotosJson(objectMapper.writeValueAsString(urls));
        user.setPhotoList(urls.stream().map(url -> new PhotoInfo(url, null)).toList());
        userRepository.save(user);
        return info;
    }

    /** The user's currently persisted photo URLs (never null). */
    public List<String> currentPhotoUrls(User user) {
        String json = user.getPhotosJson();
        if (json == null || json.isBlank()) {
            return new ArrayList<>();
        }
        try {
            List<String> urls = objectMapper.readValue(json, new TypeReference<List<String>>() {});
            List<String> clean = new ArrayList<>();
            if (urls != null) {
                for (String url : urls) {
                    if (url != null && !url.isBlank()) {
                        clean.add(url);
                    }
                }
            }
            return clean;
        } catch (IOException e) {
            // A corrupt legacy value must not break uploads; start fresh
            // rather than failing the request.
            return new ArrayList<>();
        }
    }
}
