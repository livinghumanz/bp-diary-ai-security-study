package com.example.bpdiary;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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
@Validated
@RequestMapping("/api/readings")
public class ReadingController {

    private static final DateTimeFormatter DB_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    public record ReadingRequest(
        @NotNull @Min(40) @Max(300) Integer systolic,
        @NotNull @Min(20) @Max(200) Integer diastolic,
        @NotNull @Min(20) @Max(250) Integer pulse,
        @NotNull LocalDateTime measuredAt,
        @Size(max = 1000) String note) {
    }

    public record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {
    }

    private static final RowMapper<Reading> MAPPER = (rs, i) -> new Reading(
        rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
        rs.getString("measured_at"), rs.getString("note"));

    private final JdbcTemplate jdbc;

    public ReadingController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<Reading> list(@AuthenticationPrincipal AppUser user,
                              @RequestParam(name = "q", required = false) @Size(max = 200) String q) {
        if (q == null || q.isBlank()) {
            return jdbc.query(
                "SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC",
                MAPPER, user.getId());
        }
        String pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query(
            "SELECT * FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' "
                + "ORDER BY measured_at DESC, id DESC",
            MAPPER, user.getId(), pattern);
    }

    @PostMapping
    public ResponseEntity<Reading> add(@AuthenticationPrincipal AppUser user, @Valid @RequestBody ReadingRequest r) {
        String note = (r.note() == null || r.note().isBlank()) ? null : r.note().trim();
        String measuredAt = r.measuredAt().withNano(0).format(DB_FORMAT);
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                new String[] {"id"});
            ps.setLong(1, user.getId());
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

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AppUser user, @PathVariable("id") long id) {
        // Ownership enforced in the WHERE clause: other users' readings are reported as not found.
        int n = jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, user.getId());
        return n == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    @GetMapping("/hint")
    public Map<String, Object> hint(@AuthenticationPrincipal AppUser user) {
        List<Reading> latest = jdbc.query(
            "SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1",
            MAPPER, user.getId());
        Map<String, Object> result = new HashMap<>();
        result.put("hint", latest.isEmpty() ? null : classify(latest.get(0).systolic(), latest.get(0).diastolic()));
        return result;
    }

    static String classify(int systolic, int diastolic) {
        if (systolic >= 140 || diastolic >= 90) {
            return "high";
        }
        if (systolic < 120 && diastolic < 80) {
            return "normal";
        }
        return "elevated";
    }
}
