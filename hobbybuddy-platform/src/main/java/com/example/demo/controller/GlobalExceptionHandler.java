package com.example.demo.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Global error handling (P1 item 2).
 *
 * <p>Before this advice existed, unchecked exceptions (e.g. a
 * {@code ClassCastException} from an unchecked {@code (String)} / {@code (Integer)}
 * cast on a {@code Map<String, Object>} request body) bubbled up as bare
 * HTTP 500s. Error bodies are intentionally generic: internal messages,
 * exception class names and stack traces are never sent to the client
 * (see also {@code server.error.include-message=never} in production).
 * Full details are logged server-side.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** Malformed JSON, wrong JSON types, failed @Valid bean validation. */
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentNotValidException.class})
    public ResponseEntity<Map<String, Object>> handleBadRequest(Exception e) {
        logger.warn("[Error] Bad request: {}", e.getClass().getSimpleName());
        Map<String, Object> body = new LinkedHashMap<>();
        if (e instanceof MethodArgumentNotValidException ex && !ex.getBindingResult().getFieldErrors().isEmpty()) {
            // Surface the (developer-written, safe) constraint message as
            // the error — e.g. "Receiver ID is required" — so clients and
            // existing tests get a specific, actionable 400, not a generic one.
            Map<String, String> fields = new LinkedHashMap<>();
            ex.getBindingResult().getFieldErrors()
                    .forEach(err -> fields.put(err.getField(),
                            err.getDefaultMessage() != null ? err.getDefaultMessage() : "Invalid value"));
            body.put("error", ex.getBindingResult().getFieldErrors().get(0).getDefaultMessage() != null
                    ? ex.getBindingResult().getFieldErrors().get(0).getDefaultMessage()
                    : "Invalid request");
            body.put("fields", fields);
            body.put("message", "The request body is invalid. Check the field types and required fields.");
        } else {
            body.put("error", "Invalid request");
            body.put("message", "The request body is invalid. Check the field types and required fields.");
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
    }

    /** Wrong path/query parameter type (e.g. /api/users/abc). */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, Object>> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        logger.warn("[Error] Type mismatch on parameter '{}'", e.getName());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "Invalid request",
                "message", "A request parameter has an invalid value."));
    }

    /** Bean-validation failures raised outside a controller method argument. */
    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<Map<String, Object>> handleConstraintViolation(ConstraintViolationException e) {
        logger.warn("[Error] Constraint violation");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "Invalid request",
                "message", "A value failed validation."));
    }

    /** Bad input that controllers surface as IllegalArgumentException. */
    @ExceptionHandler({IllegalArgumentException.class, ClassCastException.class, NumberFormatException.class})
    public ResponseEntity<Map<String, Object>> handleIllegalArgument(RuntimeException e) {
        logger.warn("[Error] Invalid argument: {}", e.getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "Invalid request",
                "message", "A value in the request is invalid."));
    }

    /** Unique-constraint / FK violations, e.g. duplicate registration racing the check. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> handleDataIntegrity(DataIntegrityViolationException e) {
        logger.warn("[Error] Data integrity violation: {}", e.getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "error", "Conflict",
                "message", "The request conflicts with existing data."));
    }

    /** Multipart file bigger than spring.servlet.multipart.max-file-size. */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, Object>> handleMaxUploadSize(MaxUploadSizeExceededException e) {
        logger.warn("[Error] Upload too large");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "File too large — max 10 MB",
                "message", "The uploaded file exceeds the maximum allowed size."));
    }

    /**
     * Missing static resource (e.g. GET / when no SPA shell is bundled in
     * the backend image, or a bot probing a random path): a quiet 404,
     * not a 500 with a full stack trace in the logs.
     */
    @ExceptionHandler(org.springframework.web.servlet.resource.NoResourceFoundException.class)
    public ResponseEntity<Map<String, Object>> handleNoResource(
            org.springframework.web.servlet.resource.NoResourceFoundException e) {
        logger.debug("[Error] No static resource: {}", e.getResourcePath());
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                "error", "Not found",
                "message", "The requested resource does not exist."));
    }

    /** Catch-all: never leak the exception message, class or stack trace. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleUnexpected(Exception e) {
        logger.error("[Error] Unexpected error: {}", e.getClass().getSimpleName(), e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                "error", "Server error",
                "message", "Something went wrong. Please try again later."));
    }
}
