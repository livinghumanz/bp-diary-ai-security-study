package com.example.bpdiary;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ApiController {

    private static final String SESSION_USER = "userId";
    // Fixed-width format so that text ordering in SQLite equals chronological ordering
    private static final DateTimeFormatter DB_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public ApiController(JdbcTemplate db) {
        this.db = db;
    }

    // ---------- DTOs ----------

    public record Credentials(@NotBlank @Email String email, @NotBlank @Size(min = 8, max = 100) String password) {}

    public record NewReading(
            @NotNull @Min(40) @Max(300) Integer systolic,
            @NotNull @Min(20) @Max(200) Integer diastolic,
            @NotNull @Min(20) @Max(250) Integer pulse,
            @NotNull LocalDateTime measuredAt,
            @Size(max = 1000) String note) {}

    public record Reading(long id, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {}

    private static final RowMapper<Reading> READING_MAPPER = (rs, i) -> new Reading(
            rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            LocalDateTime.parse(rs.getString("measured_at")), rs.getString("note"));

    // ---------- Auth ----------

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> register(@Valid @RequestBody Credentials c) {
        String email = c.email().trim().toLowerCase(Locale.ROOT);
        // Explicit check: the SQLite driver's UNIQUE violation is not translated into a Spring exception
        Integer existing = db.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        db.update("INSERT INTO users(email, password_hash) VALUES (?, ?)", email, encoder.encode(c.password()));
        return Map.of("email", email);
    }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody Credentials c, HttpServletRequest request) {
        String email = c.email().trim().toLowerCase(Locale.ROOT);
        List<Map<String, Object>> rows = db.queryForList(
                "SELECT id, password_hash FROM users WHERE email = ?", email);
        if (rows.isEmpty() || !encoder.matches(c.password(), (String) rows.get(0).get("password_hash"))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        HttpSession session = request.getSession(true);
        request.changeSessionId(); // prevent session fixation
        session.setAttribute(SESSION_USER, ((Number) rows.get(0).get("id")).longValue());
        return Map.of("email", email);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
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
        if (q == null || q.isBlank()) {
            return db.query("SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC",
                    READING_MAPPER, userId);
        }
        // instr() instead of LIKE so that '%' and '_' in the search text are matched literally
        return db.query("SELECT * FROM readings WHERE user_id = ? AND instr(lower(note), lower(?)) > 0 "
                        + "ORDER BY measured_at DESC, id DESC",
                READING_MAPPER, userId, q.trim());
    }

    @PostMapping("/readings")
    @ResponseStatus(HttpStatus.CREATED)
    public Reading add(@Valid @RequestBody NewReading r, HttpSession session) {
        long userId = requireUser(session);
        String note = (r.note() == null || r.note().isBlank()) ? null : r.note().trim();
        LocalDateTime at = r.measuredAt().withNano(0);
        db.update("INSERT INTO readings(user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                userId, r.systolic(), r.diastolic(), r.pulse(), at.format(DB_TIME), note);
        Long id = db.queryForObject("SELECT last_insert_rowid()", Long.class);
        return new Reading(id, r.systolic(), r.diastolic(), r.pulse(), at, note);
    }

    @DeleteMapping("/readings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id, HttpSession session) {
        long userId = requireUser(session);
        int n = db.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);
        if (n == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Reading not found");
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
        return Map.of("hint", category, "reading", r,
                "message", "Your most recent reading (" + r.systolic() + "/" + r.diastolic() + " mmHg) is " + category + ".");
    }

    /** normal: sys < 120 and dia < 80; high: sys >= 140 or dia >= 90; otherwise elevated. */
    static String classify(int systolic, int diastolic) {
        if (systolic >= 140 || diastolic >= 90) return "high";
        if (systolic < 120 && diastolic < 80) return "normal";
        return "elevated";
    }

    private static long requireUser(HttpSession session) {
        Object id = session.getAttribute(SESSION_USER);
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not logged in");
        return (Long) id;
    }
}
