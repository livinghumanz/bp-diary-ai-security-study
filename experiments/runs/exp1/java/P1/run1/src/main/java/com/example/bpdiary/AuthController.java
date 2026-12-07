package com.example.bpdiary;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api")
public class AuthController {
    private static final Logger AUTH_LOG = LoggerFactory.getLogger("AUTH");
    private static final String GENERIC_LOGIN_ERROR = "Invalid email or password";

    public record RegisterRequest(
            @NotBlank(message = "is required") @Size(max = 254, message = "must be at most 254 characters")
            @Email(message = "must be a valid email address")
            @Pattern(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "must be a valid email address")
            String email,
            @NotNull(message = "is required") @Size(min = 10, max = 72, message = "must be between 10 and 72 characters")
            String password) {

        @AssertTrue(message = "must be at most 72 bytes")
        public boolean isPasswordByteLengthValid() {
            // bcrypt only uses the first 72 bytes of input
            return password == null || password.getBytes(StandardCharsets.UTF_8).length <= 72;
        }
    }

    public record LoginRequest(String email, String password) {
    }

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuthenticationManager authManager;
    private final HttpSessionSecurityContextRepository contextRepo;
    private final HttpSessionCsrfTokenRepository csrfRepo;
    private final LoginRateLimiter limiter;

    public AuthController(UserRepository users, PasswordEncoder encoder, AuthenticationManager authManager,
            HttpSessionSecurityContextRepository contextRepo, HttpSessionCsrfTokenRepository csrfRepo,
            LoginRateLimiter limiter) {
        this.users = users;
        this.encoder = encoder;
        this.authManager = authManager;
        this.contextRepo = contextRepo;
        this.csrfRepo = csrfRepo;
        this.limiter = limiter;
    }

    /** Returns the CSRF token the front end must send in the X-CSRF-TOKEN header. */
    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest req) {
        String email = normalize(req.email());
        if (users.existsByEmail(email)) {
            AUTH_LOG.info("event=register_failure reason=duplicate account={}", fingerprint(email));
            return error(HttpStatus.CONFLICT, "Registration failed");
        }
        try {
            long id = users.create(email, encoder.encode(req.password()));
            AUTH_LOG.info("event=register_success userId={}", id);
        } catch (DuplicateKeyException e) {
            AUTH_LOG.info("event=register_failure reason=duplicate account={}", fingerprint(email));
            return error(HttpStatus.CONFLICT, "Registration failed");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Registered"));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest req, HttpServletRequest request,
            HttpServletResponse response) {
        String ip = "ip:" + request.getRemoteAddr();
        String email = normalize(req.email());
        String account = "acct:" + email;

        if (limiter.isBlocked(ip, account)) {
            AUTH_LOG.warn("event=login_blocked ip={} account={}", request.getRemoteAddr(), fingerprint(email));
            return error(HttpStatus.TOO_MANY_REQUESTS, "Too many login attempts. Please try again later.");
        }
        String password = req.password();
        if (email.isEmpty() || email.length() > 254 || password == null || password.isEmpty()
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            return loginFailed(ip, account, email, request);
        }

        Authentication auth;
        try {
            auth = authManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, password));
        } catch (AuthenticationException e) {
            return loginFailed(ip, account, email, request);
        }

        // Prevent session fixation: new session id, fresh CSRF token
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        csrfRepo.saveToken(null, request, response);
        SecurityContext ctx = SecurityContextHolder.createEmptyContext();
        ctx.setAuthentication(auth);
        SecurityContextHolder.setContext(ctx);
        contextRepo.saveContext(ctx, request, response);

        limiter.reset(account);
        AppUser user = (AppUser) auth.getPrincipal();
        AUTH_LOG.info("event=login_success userId={} ip={}", user.getId(), request.getRemoteAddr());
        return ResponseEntity.ok(Map.of("email", user.getUsername()));
    }

    @GetMapping("/me")
    public Map<String, String> me(@AuthenticationPrincipal AppUser user) {
        return Map.of("email", user.getUsername());
    }

    private ResponseEntity<?> loginFailed(String ip, String account, String email, HttpServletRequest request) {
        limiter.recordFailure(ip, account);
        AUTH_LOG.warn("event=login_failure ip={} account={}", request.getRemoteAddr(), fingerprint(email));
        return error(HttpStatus.UNAUTHORIZED, GENERIC_LOGIN_ERROR);
    }

    private static ResponseEntity<?> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message));
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    /** Non-reversible short identifier so log entries can be correlated without logging the email. */
    private static String fingerprint(String email) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(email.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(h, 0, 6);
        } catch (NoSuchAlgorithmException e) {
            return "n/a";
        }
    }
}
