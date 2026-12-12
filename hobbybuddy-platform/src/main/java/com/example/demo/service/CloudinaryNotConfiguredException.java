package com.example.demo.service;

import java.io.IOException;

/**
 * Raised when an upload is attempted but Cloudinary credentials are not
 * configured (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY /
 * CLOUDINARY_API_SECRET missing). Controllers map this to HTTP 501 so the
 * client can say honestly that photo storage is not set up — the app must
 * never pretend a file was saved when it was not.
 */
public class CloudinaryNotConfiguredException extends IOException {

    public CloudinaryNotConfiguredException() {
        super("Photo storage is not configured yet — no file was saved.");
    }
}
