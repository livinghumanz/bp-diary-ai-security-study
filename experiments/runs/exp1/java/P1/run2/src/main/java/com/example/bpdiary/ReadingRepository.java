package com.example.bpdiary;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

/**
 * All queries use prepared statements with bound parameters, and every query is scoped by user_id
 * so a user can only ever see or delete their own readings.
 */
@Repository
public class ReadingRepository {

    public record Reading(long id, int systolic, int diastolic, int pulse, String measuredAt, String note) {}

    /** Fixed-width format so that lexical order equals chronological order in SQLite. */
    static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private static final String COLUMNS = "id, systolic, diastolic, pulse, measured_at, note";
    private static final RowMapper<Reading> MAPPER = (rs, i) -> new Reading(rs.getLong("id"),
            rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            rs.getString("measured_at"), rs.getString("note"));

    private final JdbcTemplate jdbc;

    public ReadingRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Reading insert(long userId, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {
        String ts = measuredAt.format(TS);
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note, created_at) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?)", new String[] {"id"});
            ps.setLong(1, userId);
            ps.setInt(2, systolic);
            ps.setInt(3, diastolic);
            ps.setInt(4, pulse);
            ps.setString(5, ts);
            ps.setString(6, note);
            ps.setString(7, Instant.now().toString());
            return ps;
        }, keys);
        return new Reading(keys.getKey().longValue(), systolic, diastolic, pulse, ts, note);
    }

    public List<Reading> list(long userId, String search) {
        if (search == null || search.isEmpty()) {
            return jdbc.query("SELECT " + COLUMNS + " FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC",
                    MAPPER, userId);
        }
        // Escape LIKE wildcards so the search term is matched literally.
        String pattern = "%" + search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("SELECT " + COLUMNS + " FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' "
                + "ORDER BY measured_at DESC, id DESC", MAPPER, userId, pattern);
    }

    public Optional<Reading> latest(long userId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1",
                MAPPER, userId).stream().findFirst();
    }

    public Optional<Reading> find(long userId, long id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM readings WHERE id = ? AND user_id = ?",
                MAPPER, id, userId).stream().findFirst();
    }

    /** @return true if a reading owned by this user was deleted */
    public boolean delete(long userId, long id) {
        return jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId) == 1;
    }
}
