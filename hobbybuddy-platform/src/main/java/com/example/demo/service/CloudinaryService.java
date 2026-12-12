package com.example.demo.service;

import java.io.IOException;
import org.springframework.web.multipart.MultipartFile;
import com.example.demo.model.PhotoInfo;

/**
 * Minimal wrapper around Cloudinary upload functionality.
 * The real implementation can be swapped out – tests mock this interface.
 */
public interface CloudinaryService {

    /**
     * True when Cloudinary credentials are configured and uploads can
     * actually happen. When false, {@link #upload} throws
     * {@link CloudinaryNotConfiguredException} and endpoints answer 501.
     */
    default boolean isConfigured() {
        return false;
    }

    /**
     * Upload a file for the given user and return a {@link PhotoInfo}
     * containing the public URL and Cloudinary public ID.
     */
    PhotoInfo upload(MultipartFile file, Long userId) throws IOException;

    /**
     * Upload into a specific Cloudinary folder (e.g. profile photos vs
     * chat attachments, so assets stay organised per user and purpose).
     * The default implementation ignores the folder.
     */
    default PhotoInfo upload(MultipartFile file, Long userId, String folder) throws IOException {
        return upload(file, userId);
    }
}
