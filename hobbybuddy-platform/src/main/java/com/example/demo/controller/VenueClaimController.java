package com.example.demo.controller;

import com.example.demo.model.VenueClaim;
import com.example.demo.repository.VenueClaimRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Set;

/**
 * Claim-your-venue: clubs/venues propose their official RSS/iCal feed.
 * Submissions are PENDING moderation and never auto-published; the owner
 * verifies permission, then allowlists the feed in EVENT_FEEDS.
 */
@RestController
@RequestMapping("/api/venue-claims")
public class VenueClaimController {

    @Autowired VenueClaimRepository repository;

    @PostMapping
    public ResponseEntity<?> submit(@RequestBody Map<String, Object> body) {
        String venue = str(body.get("venueName"));
        String city = str(body.get("city"));
        String email = str(body.get("contactEmail"));
        String feed = str(body.get("feedUrl"));
        String website = str(body.get("websiteUrl"));
        if (venue == null || city == null || email == null || !email.contains("@")) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "venueName, city and a valid contactEmail are required"));
        }
        if ((feed == null || !feed.startsWith("https://"))
                && (website == null || !website.startsWith("https://"))) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Provide an https feedUrl (RSS/iCal) or websiteUrl"));
        }
        VenueClaim claim = new VenueClaim();
        claim.setVenueName(venue);
        claim.setCity(city);
        String kind = str(body.get("kind"));
        claim.setKind(Set.of("activity", "nightlife", "culture").contains(kind) ? kind : "activity");
        claim.setFeedUrl(feed);
        claim.setWebsiteUrl(website);
        claim.setContactEmail(email);
        claim.setMessage(str(body.get("message")));
        repository.save(claim);
        return ResponseEntity.status(201).body(Map.of(
                "status", "pending",
                "message", "Grazie: verifichiamo il feed e vi ricontattiamo. Nulla viene pubblicato automaticamente."));
    }

    private static String str(Object value) {
        if (value == null) return null;
        String s = String.valueOf(value).trim();
        return s.isEmpty() ? null : s;
    }
}
