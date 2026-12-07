package com.example.bpdiary;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private static final String GENERIC_LOGIN_ERROR = "Invalid email or password.";

    public record RegisterRequest(
            @NotBlank @Size(max = 254)
            @Email(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "must be a valid email address")
            String email,
            @NotNull @Size(min = 10, max = 72, message = "must be between 10 and 72 characters")
            String password) {}

    public record LoginRequest(
            @NotBlank @Size(max = 254) String email,
            @NotBlank @Size(max = 200) String password) {}

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final LoginRateLimiter rateLimiter;
    private final SecurityContextRepository contextRepository;
    private final String dummyHash;

    public AuthController(UserRepository users, PasswordEncoder encoder, LoginRateLimiter rateLimiter,
                          SecurityContextRepository contextRepository) {
        this.users = users;
        this.encoder = encoder;
        this.rateLimiter = rateLimiter;
        this.contextRepository = contextRepository;
        // Used to keep response timing similar whether or not the account exists.
        this.dummyHash = encoder.encode(UUID.randomUUID().toString());
    }

    /** Returns the CSRF token the front end must send in the X-CSRF-TOKEN header. */
    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
        if (body.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            return error(HttpStatus.BAD_REQUEST, "password: is too long");
        }
        String email = normalize(body.email());
        try {
            if (users.existsByEmail(email)) {
                throw new DataIntegrityViolationException("duplicate");
            }
            long id = users.insert(email, encoder.encode(body.password()));
            log.info("AUTH register success userId={} ip={}", id, request.getRemoteAddr());
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("status", "registered"));
        } catch (DataIntegrityViolationException e) {
            log.info("AUTH register rejected (duplicate) ip={}", request.getRemoteAddr());
            return error(HttpStatus.CONFLICT, "Registration failed. Please check your details or log in.");
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest body,
                                   HttpServletRequest request, HttpServletResponse response) {
        String ip = request.getRemoteAddr();
        String email = normalize(body.email());

        if (rateLimiter.isBlocked(ip, email)) {
            log.warn("AUTH login blocked by rate limit ip={}", ip);
            return error(HttpStatus.TOO_MANY_REQUESTS, "Too many login attempts. Please try again later.");
        }

        var user = users.findByEmail(email);
        boolean passwordOk = encoder.matches(body.password(), user.map(UserRepository.User::passwordHash).orElse(dummyHash));
        if (user.isEmpty() || !passwordOk) {
            rateLimiter.recordFailure(ip, email);
            log.warn("AUTH login failure ip={}", ip);
            return error(HttpStatus.UNAUTHORIZED, GENERIC_LOGIN_ERROR);
        }
        rateLimiter.reset(email);

        // Start a fresh session (prevents session fixation and rotates the CSRF token).
        HttpSession old = request.getSession(false);
        if (old != null) {
            old.invalidate();
        }
        request.getSession(true);

        long userId = user.get().id();
        var auth = UsernamePasswordAuthenticationToken.authenticated(
                userId, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);

        log.info("AUTH login success userId={} ip={}", userId, ip);
        return ResponseEntity.ok(Map.of("email", user.get().email()));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal Long userId) {
        return users.findEmailById(userId)
                .<ResponseEntity<?>>map(email -> ResponseEntity.ok(Map.of("email", email)))
                .orElseGet(() -> error(HttpStatus.UNAUTHORIZED, "Not authenticated."));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    static ResponseEntity<Map<String, String>> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message));
    }
}
