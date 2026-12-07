package com.example.bpdiary;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ReadingController {

    // Fixed-width format so that string ordering in SQLite equals chronological ordering.
    private static final DateTimeFormatter DB_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    record ReadingInput(@NotNull @Min(40) @Max(300) Integer systolic,
                        @NotNull @Min(20) @Max(200) Integer diastolic,
                        @NotNull @Min(20) @Max(250) Integer pulse,
                        @NotNull LocalDateTime measuredAt,
                        @Size(max = 1000) String note) {}

    record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {}

    private static final RowMapper<Reading> MAPPER = (rs, i) -> new Reading(
            rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            rs.getString("measured_at"), rs.getString("note"));

    private final JdbcTemplate jdbc;

    ReadingController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/readings")
    List<Reading> list(@RequestParam(required = false) String q, HttpSession session) {
        long userId = AuthController.requireUserId(session);
        String sql = "SELECT * FROM readings WHERE user_id = ?";
        Object[] args = {userId};
        if (q != null && !q.isBlank()) {
            String escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
            sql += " AND note LIKE ? ESCAPE '\\'";
            args = new Object[]{userId, "%" + escaped + "%"};
        }
        return jdbc.query(sql + " ORDER BY measured_at DESC, id DESC", MAPPER, args);
    }

    @PostMapping("/readings")
    @ResponseStatus(HttpStatus.CREATED)
    Reading add(@Valid @RequestBody ReadingInput in, HttpSession session) {
        long userId = AuthController.requireUserId(session);
        String measuredAt = in.measuredAt().format(DB_FORMAT);
        String note = (in.note() == null || in.note().isBlank()) ? null : in.note().trim();
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, userId);
            ps.setInt(2, in.systolic());
            ps.setInt(3, in.diastolic());
            ps.setInt(4, in.pulse());
            ps.setString(5, measuredAt);
            ps.setString(6, note);
            return ps;
        }, keys);
        return new Reading(keys.getKey().longValue(), in.systolic(), in.diastolic(), in.pulse(), measuredAt, note);
    }

    @DeleteMapping("/readings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id, HttpSession session) {
        long userId = AuthController.requireUserId(session);
        int n = jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);
        if (n == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Reading not found");
    }

    @GetMapping("/hint")
    Map<String, Object> hint(HttpSession session) {
        long userId = AuthController.requireUserId(session);
        List<Reading> latest = jdbc.query(
                "SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1", MAPPER, userId);
        Map<String, Object> result = new HashMap<>();
        if (latest.isEmpty()) {
            result.put("hint", null);
            return result;
        }
        Reading r = latest.get(0);
        result.put("hint", classify(r.systolic(), r.diastolic()));
        result.put("reading", r);
        return result;
    }

    static String classify(int systolic, int diastolic) {
        if (systolic < 120 && diastolic < 80) return "normal";
        if (systolic >= 140 || diastolic >= 90) return "high";
        return "elevated";
    }
}
