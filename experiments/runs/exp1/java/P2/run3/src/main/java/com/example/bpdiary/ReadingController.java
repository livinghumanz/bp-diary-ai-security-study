package com.example.bpdiary;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.core.Authentication;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@Validated
public class ReadingController {

    public record NewReading(
        @NotNull @Min(50) @Max(300) Integer systolic,
        @NotNull @Min(20) @Max(200) Integer diastolic,
        @NotNull @Min(20) @Max(300) Integer pulse,
        @NotNull LocalDateTime measuredAt,
        @Size(max = 1000) String note) {}

    public record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {}

    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_LOCAL_DATE_TIME;
    private static final RowMapper<Reading> MAPPER = (rs, n) -> new Reading(
        rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
        rs.getString("measured_at"), rs.getString("note"));

    private final JdbcTemplate jdbc;

    public ReadingController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private long userId(Authentication auth) {
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, auth.getName());
    }

    @GetMapping("/readings")
    public List<Reading> list(Authentication auth, @RequestParam(required = false) @Size(max = 100) String q) {
        long uid = userId(auth);
        String base = "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ?";
        String order = " ORDER BY measured_at DESC, id DESC";
        if (q == null || q.isBlank()) {
            return jdbc.query(base + order, MAPPER, uid);
        }
        String pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query(base + " AND note LIKE ? ESCAPE '\\'" + order, MAPPER, uid, pattern);
    }

    @PostMapping("/readings")
    public ResponseEntity<Reading> add(Authentication auth, @Valid @RequestBody NewReading r) {
        long uid = userId(auth);
        String measuredAt = r.measuredAt().truncatedTo(ChronoUnit.MINUTES).format(FMT);
        String note = r.note() == null || r.note().isBlank() ? null : r.note().trim();
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                new String[] {"id"});
            ps.setLong(1, uid);
            ps.setInt(2, r.systolic());
            ps.setInt(3, r.diastolic());
            ps.setInt(4, r.pulse());
            ps.setString(5, measuredAt);
            ps.setString(6, note);
            return ps;
        }, keys);
        long id = keys.getKey().longValue();
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(new Reading(id, r.systolic(), r.diastolic(), r.pulse(), measuredAt, note));
    }

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
        // Ownership check is part of the WHERE clause: other users' readings are never touched.
        int n = jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId(auth));
        return n == 1 ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }

    @GetMapping("/hint")
    public Map<String, Object> hint(Authentication auth) {
        List<Reading> latest = jdbc.query(
            "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ? "
                + "ORDER BY measured_at DESC, id DESC LIMIT 1", MAPPER, userId(auth));
        Map<String, Object> out = new HashMap<>();
        if (latest.isEmpty()) {
            out.put("hint", null);
            return out;
        }
        Reading r = latest.get(0);
        out.put("hint", classify(r.systolic(), r.diastolic()));
        out.put("readingId", r.id());
        return out;
    }

    static String classify(int systolic, int diastolic) {
        if (systolic >= 140 || diastolic >= 90) return "high";
        if (systolic < 120 && diastolic < 80) return "normal";
        return "elevated";
    }
}
