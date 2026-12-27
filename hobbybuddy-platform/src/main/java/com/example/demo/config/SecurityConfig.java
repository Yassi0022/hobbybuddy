package com.example.demo.config;

import com.example.demo.security.CustomUserDetailsService;
import com.example.demo.security.JwtRequestFilter;
import com.example.demo.security.RateLimitFilter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.PathRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.http.MediaType;
import org.springframework.web.cors.CorsConfigurationSource;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Autowired
    private CustomUserDetailsService userDetailsService;

    @Autowired
    private JwtRequestFilter jwtRequestFilter;

    @Autowired
    private RateLimitFilter rateLimitFilter;

    @Autowired
    private CorsConfigurationSource corsConfigurationSource;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authConfig) throws Exception {
        return authConfig.getAuthenticationManager();
    }

    /**
     * Returns 401 JSON for API requests instead of redirecting to /login page.
     * Browser page requests still get redirected via formLogin.
     */
    @Bean
    public AuthenticationEntryPoint apiAuthenticationEntryPoint() {
        return (request, response, authException) -> {
            String accept = request.getHeader("Accept");
            String path = request.getRequestURI();
            boolean isApiRequest = path.startsWith("/api/") || path.startsWith("/ws-chat/")
                    || (accept != null && accept.contains(MediaType.APPLICATION_JSON_VALUE));
            if (isApiRequest) {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.setCharacterEncoding("UTF-8");
                String json = "{\"error\":\"Unauthorized\",\"message\":\"Authentication required. Provide a valid JWT token.\",\"status\":401}";
                response.getWriter().write(json);
                response.getWriter().flush();
            } else {
                // For browser page requests, redirect to login
                response.sendRedirect("/login");
            }
        };
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .authorizeHttpRequests(auth -> auth
                // Static resources — permitAll (replaces web.ignoring() for proper filter-chain traversal)
                .requestMatchers(PathRequest.toStaticResources().atCommonLocations()).permitAll()
                .requestMatchers(
                    "/index.html", "/css/**", "/js/**", "/images/**", "/assets/**",
                    "/manifest.json", "/service-worker.js", "/favicon.ico",
                    "/favicon.svg", "/icons.svg", "/error"
                ).permitAll()
                // API public endpoints
                .requestMatchers("/api/health").permitAll()
                // Guest funnel measurement (privacy-safe, allowlisted names)
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/funnel/events").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/venue-claims").permitAll()
                .requestMatchers("/api/users/login", "/api/users/register", "/api/users").permitAll()
                .requestMatchers("/api/users/forgot-password", "/api/users/reset-password").permitAll()
                // Email verification: the link is clicked and resend is requested
                // before login, so both must be reachable unauthenticated.
                // (JwtRequestFilter already allowlists them for the verification
                // gate; without permitAll here they fell under /api/** and 401'd.)
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/users/verify").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/users/send-verification").permitAll()
                // Uploaded photos/attachments are served from Cloudinary's
                // CDN, never from this server — so there is no public
                // /uploads/** or /api/photos/file/** route to permit.
                // POST /api/photos falls under /api/** authenticated below.
                .requestMatchers("/ws-chat/**").permitAll()
                .requestMatchers("/api/messages/**").authenticated()
                // Events: GET is public (browsing), POST/PUT/DELETE require auth
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/events", "/api/events/**").permitAll()
                // Batch3 shareable public profile: only when the owner opted in
                // (controller 404s otherwise); payload is privacy-safe by design.
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/public/profiles/**").permitAll()
                .requestMatchers("/api/**").authenticated()
                // SPA routes
                .requestMatchers("/", "/login", "/register", "/quiz", "/dashboard", "/discover", "/events", "/profile", "/privacy", "/terms", "/messages", "/feed", "/settings", "/verify").permitAll()
                .anyRequest().authenticated()
            )
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(apiAuthenticationEntryPoint())
            )
            .formLogin(form -> form
                .loginPage("/login")
                .loginProcessingUrl("/login")
                .usernameParameter("email")
                .passwordParameter("password")
                .defaultSuccessUrl("/dashboard", true)
                .permitAll()
            )
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/login?logout")
                .deleteCookies("jwt")
                .invalidateHttpSession(true)
                .permitAll()
            )
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )
            .userDetailsService(userDetailsService);

        http.addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class);
        http.addFilterBefore(jwtRequestFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    // Note: web.ignoring() has been replaced with permitAll() in the filter chain
    // above. This ensures static resources still go through the security filter chain
    // (getting proper security headers) while remaining publicly accessible.
}
