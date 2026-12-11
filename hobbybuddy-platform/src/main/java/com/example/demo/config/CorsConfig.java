package com.example.demo.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
public class CorsConfig {

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        // P1 item 3: wildcards do NOT work in setAllowedOrigins — the
        // "https://*.vercel.app" entry silently matched nothing, so preview
        // deployments were CORS-blocked. Patterns go in
        // setAllowedOriginPatterns (as the WS config already does).
        config.setAllowedOrigins(List.of(
            "http://localhost:3000",
            "http://localhost:5173",
            "http://localhost:8080",
            "https://hobbybuddy.app",
            "https://hobbybuddy.vercel.app",
            "https://hobbybuddy-springboot.onrender.com",
            "https://hobbybuddy-matching.onrender.com"
        ));
        config.setAllowedOriginPatterns(List.of("https://*.vercel.app"));
        // PATCH: match confirm is @PatchMapping (MatchRequestController).
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization", "Set-Cookie"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
