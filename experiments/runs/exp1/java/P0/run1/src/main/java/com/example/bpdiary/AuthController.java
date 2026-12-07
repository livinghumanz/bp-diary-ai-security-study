package com.example.bpdiary;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    static final String SESSION_USER_ID = "userId";

    record Credentials(@NotBlank @Email @Size(max = 254) String email,
                       @NotBlank @Size(min = 8, max = 72) String password) {}

    private final JdbcTemplate jdbc;
    private final BCryptPasswordEncoder encoder;

    AuthController(JdbcTemplate jdbc, BCryptPasswordEncoder encoder) {
        this.jdbc = jdbc;
        this.encoder = encoder;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> register(@Valid @RequestBody Credentials c) {
        String email = c.email().trim().toLowerCase();
        Integer existing = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        jdbc.update("INSERT INTO users (email, password_hash) VALUES (?, ?)", email, encoder.encode(c.password()));
        return Map.of("email", email);
    }

    @PostMapping("/login")
    Map<String, Object> login(@Valid @RequestBody Credentials c, HttpServletRequest request) {
        String email = c.email().trim().toLowerCase();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, password_hash FROM users WHERE email = ?", email);
        if (rows.isEmpty() || !encoder.matches(c.password(), (String) rows.get(0).get("password_hash"))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        HttpSession session = request.getSession(true);
        request.changeSessionId(); // prevent session fixation
        session.setAttribute(SESSION_USER_ID, ((Number) rows.get(0).get("id")).longValue());
        session.setAttribute("email", email);
        return Map.of("email", email);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
    }

    @GetMapping("/me")
    Map<String, Object> me(HttpSession session) {
        requireUserId(session);
        return Map.of("email", session.getAttribute("email"));
    }

    static long requireUserId(HttpSession session) {
        Object id = session.getAttribute(SESSION_USER_ID);
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not logged in");
        return (Long) id;
    }
}
