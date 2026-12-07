package com.example.bpdiary;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private static final String LOGIN_FAILED = "Invalid email or password.";

    public record RegisterRequest(
            @NotBlank @Size(max = 254) @Email
            @Pattern(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "must be a valid email address")
            String email,
            @NotBlank @Size(min = 10, max = 72, message = "must be between 10 and 72 characters")
            String password) {}

    public record LoginRequest(
            @NotBlank @Size(max = 254) String email,
            @NotBlank @Size(max = 72) String password) {}

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final SecurityContextRepository contextRepository;
    private final LoginRateLimiter rateLimiter;
    /** Used to equalise timing when the account does not exist. */
    private final String dummyHash;

    public AuthController(UserRepository users, PasswordEncoder encoder,
                          SecurityContextRepository contextRepository, LoginRateLimiter rateLimiter) {
        this.users = users;
        this.encoder = encoder;
        this.contextRepository = contextRepository;
        this.rateLimiter = rateLimiter;
        this.dummyHash = encoder.encode("dummy-password-for-timing");
    }

    /** Returns the CSRF token the front end must send in the X-XSRF-TOKEN header on state-changing requests. */
    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest req, HttpServletRequest http) {
        String email = normalise(req.email());
        if (req.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            return ResponseEntity.badRequest().body(Map.of("error", "Validation failed",
                    "fields", Map.of("password", "is too long")));
        }
        boolean created = users.create(email, encoder.encode(req.password()));
        if (!created) {
            log.info("AUTH register_failed reason=duplicate user={} ip={}", mask(email), ip(http));
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Registration could not be completed."));
        }
        log.info("AUTH register_success user={} ip={}", mask(email), ip(http));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Registered. Please log in."));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest req,
                                   HttpServletRequest http, HttpServletResponse response) {
        String email = normalise(req.email());
        String ip = ip(http);
        if (rateLimiter.isBlocked(ip, email)) {
            log.warn("AUTH login_blocked user={} ip={}", mask(email), ip);
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "Too many login attempts. Please try again later."));
        }
        Optional<UserRepository.UserRow> user = users.findByEmail(email);
        String hash = user.map(UserRepository.UserRow::passwordHash).orElse(dummyHash);
        boolean ok = matchesSafely(req.password(), hash) && user.isPresent();
        if (!ok) {
            rateLimiter.recordFailure(ip, email);
            log.warn("AUTH login_failure user={} ip={}", mask(email), ip);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", LOGIN_FAILED));
        }
        rateLimiter.reset(email);

        // Prevent session fixation: get a fresh session id on login.
        if (http.getSession(false) != null) {
            http.changeSessionId();
        }
        AppUser principal = new AppUser(user.get().id(), user.get().email());
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, http, response);

        log.info("AUTH login_success userId={} ip={}", principal.id(), ip);
        return ResponseEntity.ok(Map.of("email", principal.email()));
    }

    @GetMapping("/me")
    public Map<String, String> me() {
        return Map.of("email", AppUser.current().email());
    }

    private boolean matchesSafely(String raw, String hash) {
        try {
            return encoder.matches(raw, hash);
        } catch (IllegalArgumentException e) { // e.g. password longer than 72 bytes
            return false;
        }
    }

    private static String normalise(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    /** Masks the email for logs (PII minimisation) and strips control characters (log injection). */
    static String mask(String email) {
        String clean = email.replaceAll("[\\p{Cntrl}]", "");
        int at = clean.indexOf('@');
        if (at <= 0) {
            return "***";
        }
        return clean.charAt(0) + "***" + clean.substring(at);
    }

    private static String ip(HttpServletRequest http) {
        return http.getRemoteAddr();
    }
}
