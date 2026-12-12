package com.example.demo.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.example.demo.model.PhotoInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

/**
 * Real Cloudinary implementation (official Java SDK, already on the
 * classpath as {@code com.cloudinary:cloudinary-http44}).
 *
 * <p>Credentials come from the environment — {@code CLOUDINARY_CLOUD_NAME},
 * {@code CLOUDINARY_API_KEY}, {@code CLOUDINARY_API_SECRET} (mapped to
 * {@code cloudinary.*} properties in application.properties; values live
 * only in the Render dashboard, never in the repo).
 *
 * <p>Honest degradation: when any credential is missing (local dev, CI),
 * the bean still starts — {@link #isConfigured()} returns false and
 * {@link #upload} throws {@link CloudinaryNotConfiguredException}, which
 * controllers map to HTTP 501. Nothing is faked and startup never crashes
 * because photo storage is absent.
 *
 * <p>The test profile uses {@code CloudinaryServiceStub} instead, so the
 * IT suites never need real credentials or network access.
 */
@Component
@Profile("!test")
public class CloudinaryServiceImpl implements CloudinaryService {

    private static final Logger logger = LoggerFactory.getLogger(CloudinaryServiceImpl.class);

    /** Seam for unit tests: the actual SDK call, mockable without network. */
    @FunctionalInterface
    interface Uploader {
        Map<?, ?> upload(byte[] bytes, Map<String, Object> options) throws IOException;
    }

    private final boolean configured;
    private final Uploader uploader;

    @Autowired
    public CloudinaryServiceImpl(
            @Value("${cloudinary.cloud-name:}") String cloudName,
            @Value("${cloudinary.api-key:}") String apiKey,
            @Value("${cloudinary.api-secret:}") String apiSecret) {
        this(cloudName, apiKey, apiSecret, null);
    }

    /** Package-private constructor for tests: inject a fake uploader. */
    CloudinaryServiceImpl(String cloudName, String apiKey, String apiSecret, Uploader uploader) {
        this.configured = isPresent(cloudName) && isPresent(apiKey) && isPresent(apiSecret);
        if (!configured) {
            logger.warn("[Cloudinary] Credentials not configured — photo uploads will return 501. "
                    + "Set CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET to enable.");
            this.uploader = null;
        } else if (uploader != null) {
            this.uploader = uploader;
        } else {
            Cloudinary cloudinary = new Cloudinary(ObjectUtils.asMap(
                    "cloud_name", cloudName.trim(),
                    "api_key", apiKey.trim(),
                    "api_secret", apiSecret.trim(),
                    "secure", true));
            this.uploader = (bytes, options) -> cloudinary.uploader().upload(bytes, options);
        }
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }

    @Override
    public boolean isConfigured() {
        return configured;
    }

    @Override
    public PhotoInfo upload(MultipartFile file, Long userId) throws IOException {
        return upload(file, userId, "hobbybuddy/users/" + userId);
    }

    @Override
    public PhotoInfo upload(MultipartFile file, Long userId, String folder) throws IOException {
        if (!configured) {
            throw new CloudinaryNotConfiguredException();
        }
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("File must not be empty");
        }
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        // Images go through Cloudinary's image pipeline; anything else the
        // endpoints let through (PDF chat attachments) is stored raw so the
        // delivered URL downloads the original file.
        String resourceType = contentType.startsWith("image/") ? "image" : "raw";
        Map<String, Object> options = ObjectUtils.asMap(
                "folder", folder,
                "resource_type", resourceType,
                "use_filename", false,
                "unique_filename", true,
                "overwrite", false);
        Map<?, ?> result = uploader.upload(file.getBytes(), options);
        Object secureUrl = result.get("secure_url");
        Object publicId = result.get("public_id");
        if (secureUrl == null || publicId == null) {
            throw new IOException("Cloudinary upload returned no URL");
        }
        return new PhotoInfo(secureUrl.toString(), publicId.toString());
    }
}
