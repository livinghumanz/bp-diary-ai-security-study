package com.example.bpdiary;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    public record Credentials(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 8, max = 72) String password) {}

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final SecurityContextRepository contextRepository;
    private final RateLimiter rateLimiter = new RateLimiter(10, 5 * 60 * 1000L);
    // Used to make login timing similar whether or not the email exists.
    private final String dummyHash;

    public AuthController(JdbcTemplate jdbc, PasswordEncoder encoder, SecurityContextRepository contextRepository) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.contextRepository = contextRepository;
        this.dummyHash = encoder.encode("dummy-password-for-timing");
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody Credentials c, HttpServletRequest req) {
        if (!rateLimiter.tryAcquire(req.getRemoteAddr())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", "Too many attempts. Try again later."));
        }
        String email = c.email().trim().toLowerCase(Locale.ROOT);
        try {
            jdbc.update("INSERT INTO users (email, password_hash) VALUES (?, ?)", email, encoder.encode(c.password()));
        } catch (DataAccessException e) { // e.g. email already registered (UNIQUE constraint)
            return ResponseEntity.badRequest().body(Map.of("error", "Registration failed."));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("status", "registered"));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody Credentials c, HttpServletRequest req, HttpServletResponse res) {
        if (!rateLimiter.tryAcquire(req.getRemoteAddr())) {
            log.warn("Login rate limit exceeded");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", "Too many attempts. Try again later."));
        }
        String email = c.email().trim().toLowerCase(Locale.ROOT);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, password_hash FROM users WHERE email = ?", email);
        String hash = rows.isEmpty() ? dummyHash : (String) rows.get(0).get("password_hash");
        boolean ok = encoder.matches(c.password(), hash) && !rows.isEmpty();
        if (!ok) {
            log.warn("Failed login attempt");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password."));
        }
        long userId = ((Number) rows.get(0).get("id")).longValue();

        // Prevent session fixation: get a fresh session id on login.
        HttpSession existing = req.getSession(false);
        if (existing != null) {
            req.changeSessionId();
        }
        var auth = new UsernamePasswordAuthenticationToken(userId, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
        SecurityContext ctx = SecurityContextHolder.createEmptyContext();
        ctx.setAuthentication(auth);
        SecurityContextHolder.setContext(ctx);
        contextRepository.saveContext(ctx, req, res);
        return ResponseEntity.ok(Map.of("email", email));
    }

    @PostMapping("/logout")
    public Map<String, String> logout(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return Map.of("status", "logged out");
    }

    @GetMapping("/me")
    public Map<String, Object> me(@AuthenticationPrincipal Long userId) {
        String email = jdbc.queryForObject("SELECT email FROM users WHERE id = ?", String.class, userId);
        return Map.of("email", email);
    }
}
