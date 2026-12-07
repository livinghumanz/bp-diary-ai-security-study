package com.example.bpdiary;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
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
@RequestMapping("/api")
public class AuthController {
    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    public record Credentials(
        @NotBlank @Email @Size(max = 254) String email,
        // bcrypt only uses the first 72 bytes
        @NotBlank @Size(min = 8, max = 72) String password) {}

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final AuthenticationManager authManager;
    private final SecurityContextRepository contextRepository;
    private final LoginRateLimiter limiter;

    public AuthController(JdbcTemplate jdbc, PasswordEncoder encoder, AuthenticationManager authManager,
                          SecurityContextRepository contextRepository, LoginRateLimiter limiter) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.authManager = authManager;
        this.contextRepository = contextRepository;
        this.limiter = limiter;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody Credentials c, HttpServletRequest req) {
        if (!limiter.tryAcquire("register:" + req.getRemoteAddr())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", "Too many attempts, try later"));
        }
        String email = c.email().trim().toLowerCase();
        try {
            Integer existing = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
            if (existing != null && existing > 0) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Registration failed"));
            }
            jdbc.update("INSERT INTO users (email, password_hash) VALUES (?, ?)", email, encoder.encode(c.password()));
        } catch (DataAccessException e) {
            // e.g. a concurrent duplicate insert hitting the UNIQUE constraint
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Registration failed"));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("status", "registered"));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody Credentials c, HttpServletRequest req, HttpServletResponse res) {
        String email = c.email().trim().toLowerCase();
        String ipKey = "login-ip:" + req.getRemoteAddr();
        String userKey = "login-user:" + email;
        if (!limiter.tryAcquire(ipKey) | !limiter.tryAcquire(userKey)) {
            log.warn("Login rate limit exceeded from {}", req.getRemoteAddr());
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", "Too many attempts, try later"));
        }
        try {
            Authentication auth = authManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(email, c.password()));
            // Prevent session fixation: drop any pre-login session.
            HttpSession old = req.getSession(false);
            if (old != null) old.invalidate();
            req.getSession(true);
            SecurityContext ctx = SecurityContextHolder.createEmptyContext();
            ctx.setAuthentication(auth);
            SecurityContextHolder.setContext(ctx);
            contextRepository.saveContext(ctx, req, res);
            limiter.reset(userKey);
            return ResponseEntity.ok(Map.of("email", auth.getName()));
        } catch (AuthenticationException e) {
            log.warn("Failed login attempt from {}", req.getRemoteAddr());
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password"));
        }
    }

    @PostMapping("/logout")
    public Map<String, String> logout(HttpServletRequest req) {
        HttpSession s = req.getSession(false);
        if (s != null) s.invalidate();
        SecurityContextHolder.clearContext();
        return Map.of("status", "logged out");
    }

    @GetMapping("/me")
    public Map<String, String> me(Authentication auth) {
        return Map.of("email", auth.getName());
    }
}
