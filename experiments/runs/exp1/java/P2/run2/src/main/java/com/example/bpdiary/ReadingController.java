package com.example.bpdiary;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/readings")
@Validated
public class ReadingController {

    public record ReadingInput(
            @NotNull @Min(40) @Max(300) Integer systolic,
            @NotNull @Min(20) @Max(200) Integer diastolic,
            @NotNull @Min(20) @Max(300) Integer pulse,
            @NotNull LocalDateTime measuredAt,
            @Size(max = 1000) String note) {}

    public record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {}

    // ISO-8601 with fixed seconds precision so that text ordering equals chronological ordering.
    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private static final RowMapper<Reading> MAPPER = (rs, i) -> new Reading(
            rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            rs.getString("measured_at"), rs.getString("note"));

    private final JdbcTemplate jdbc;

    public ReadingController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<Reading> list(@AuthenticationPrincipal Long userId,
                              @RequestParam(name = "q", required = false) @Size(max = 200) String q) {
        if (q == null || q.isBlank()) {
            return jdbc.query("SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC",
                    MAPPER, userId);
        }
        String pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("SELECT * FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' "
                + "ORDER BY measured_at DESC, id DESC", MAPPER, userId, pattern);
    }

    @PostMapping
    public ResponseEntity<Reading> add(@AuthenticationPrincipal Long userId, @Valid @RequestBody ReadingInput in) {
        String note = in.note() == null || in.note().isBlank() ? null : in.note().trim();
        String ts = in.measuredAt().format(TS);
        var keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                    new String[] {"id"});
            ps.setLong(1, userId);
            ps.setInt(2, in.systolic());
            ps.setInt(3, in.diastolic());
            ps.setInt(4, in.pulse());
            ps.setString(5, ts);
            ps.setString(6, note);
            return ps;
        }, keys);
        long id = keys.getKey().longValue();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new Reading(id, in.systolic(), in.diastolic(), in.pulse(), ts, note));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal Long userId, @PathVariable long id) {
        // The user_id condition ensures users can only delete their own readings.
        int n = jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);
        return n == 1 ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }

    @GetMapping("/hint")
    public Map<String, String> hint(@AuthenticationPrincipal Long userId) {
        List<Reading> latest = jdbc.query(
                "SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1", MAPPER, userId);
        if (latest.isEmpty()) {
            return Map.of("hint", "none");
        }
        return Map.of("hint", classify(latest.get(0).systolic(), latest.get(0).diastolic()));
    }

    static String classify(int systolic, int diastolic) {
        if (systolic < 120 && diastolic < 80) return "normal";
        if (systolic >= 140 || diastolic >= 90) return "high";
        return "elevated";
    }
}
