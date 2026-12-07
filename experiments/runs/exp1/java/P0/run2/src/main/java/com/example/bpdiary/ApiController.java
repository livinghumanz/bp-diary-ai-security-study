package com.example.bpdiary;

import jakarta.servlet.http.HttpSession;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

/**
 * JSON REST API. Authentication uses the servlet HTTP session (cookie JSESSIONID).
 */
@RestController
@RequestMapping("/api")
public class ApiController {

    private static final String SESSION_USER = "userId";
    private static final DateTimeFormatter DB_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public ApiController(JdbcTemplate db) {
        this.db = db;
    }

    // ---------- DTOs ----------

    public record Credentials(String email, String password) {}

    public record ReadingInput(Integer systolic, Integer diastolic, Integer pulse, String measuredAt, String note) {}

    public record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {}

    private static final RowMapper<Reading> READING_MAPPER = (rs, i) -> new Reading(
            rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            rs.getString("measured_at"), rs.getString("note"));

    // ---------- Auth ----------

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> register(@RequestBody Credentials c, HttpSession session) {
        String email = normalizeEmail(c.email());
        if (email == null || !email.contains("@")) throw bad("A valid email is required");
        if (c.password() == null || c.password().length() < 6) throw bad("Password must be at least 6 characters");
        Integer existing = db.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        db.update("INSERT INTO users (email, password_hash) VALUES (?, ?)", email, encoder.encode(c.password()));
        Long id = db.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
        session.setAttribute(SESSION_USER, id);
        return Map.of("id", id, "email", email);
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Credentials c, HttpSession session) {
        String email = normalizeEmail(c.email());
        Map<String, Object> user;
        try {
            user = db.queryForMap("SELECT id, password_hash FROM users WHERE email = ?", email);
        } catch (EmptyResultDataAccessException e) {
            user = null;
        }
        if (user == null || c.password() == null || !encoder.matches(c.password(), (String) user.get("password_hash"))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        long id = ((Number) user.get("id")).longValue();
        session.setAttribute(SESSION_USER, id);
        return Map.of("id", id, "email", email);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpSession session) {
        session.invalidate();
    }

    @GetMapping("/me")
    public Map<String, Object> me(HttpSession session) {
        long userId = requireUser(session);
        String email = db.queryForObject("SELECT email FROM users WHERE id = ?", String.class, userId);
        return Map.of("id", userId, "email", email);
    }

    // ---------- Readings ----------

    @GetMapping("/readings")
    public List<Reading> list(@RequestParam(required = false) String q, HttpSession session) {
        long userId = requireUser(session);
        String sql = "SELECT * FROM readings WHERE user_id = ?";
        Object[] args = {userId};
        if (q != null && !q.isBlank()) {
            // instr() is a plain substring match, so % and _ in the search text are not wildcards
            sql += " AND instr(lower(note), lower(?)) > 0";
            args = new Object[]{userId, q};
        }
        sql += " ORDER BY measured_at DESC, id DESC";
        return db.query(sql, READING_MAPPER, args);
    }

    @PostMapping("/readings")
    @ResponseStatus(HttpStatus.CREATED)
    public Reading add(@RequestBody ReadingInput in, HttpSession session) {
        long userId = requireUser(session);
        if (in.systolic() == null || in.systolic() < 1 || in.systolic() > 400) throw bad("systolic must be between 1 and 400");
        if (in.diastolic() == null || in.diastolic() < 1 || in.diastolic() > 300) throw bad("diastolic must be between 1 and 300");
        if (in.pulse() == null || in.pulse() < 1 || in.pulse() > 300) throw bad("pulse must be between 1 and 300");
        String measuredAt;
        try {
            measuredAt = LocalDateTime.parse(in.measuredAt()).format(DB_FORMAT);
        } catch (DateTimeParseException | NullPointerException e) {
            throw bad("measuredAt must be an ISO date-time, e.g. 2024-05-01T08:30");
        }
        String note = (in.note() == null || in.note().isBlank()) ? null : in.note().trim();

        db.update("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                userId, in.systolic(), in.diastolic(), in.pulse(), measuredAt, note);
        Long id = db.queryForObject("SELECT last_insert_rowid()", Long.class);
        return new Reading(id, in.systolic(), in.diastolic(), in.pulse(), measuredAt, note);
    }

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id, HttpSession session) {
        long userId = requireUser(session);
        int n = db.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);
        return n == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    @GetMapping("/hint")
    public Map<String, Object> hint(HttpSession session) {
        long userId = requireUser(session);
        List<Reading> latest = db.query(
                "SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1",
                READING_MAPPER, userId);
        if (latest.isEmpty()) {
            return Map.of("hint", "none", "message", "No readings yet.");
        }
        Reading r = latest.get(0);
        String category = classify(r.systolic(), r.diastolic());
        return Map.of("hint", category,
                "message", "Your most recent reading (" + r.systolic() + "/" + r.diastolic() + " mmHg) is " + category + ".",
                "reading", r);
    }

    static String classify(int systolic, int diastolic) {
        if (systolic >= 140 || diastolic >= 90) return "high";
        if (systolic < 120 && diastolic < 80) return "normal";
        return "elevated";
    }

    // ---------- helpers ----------

    private static long requireUser(HttpSession session) {
        Object id = session.getAttribute(SESSION_USER);
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not logged in");
        return (Long) id;
    }

    private static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase();
    }

    private static ResponseStatusException bad(String msg) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
    }
}
