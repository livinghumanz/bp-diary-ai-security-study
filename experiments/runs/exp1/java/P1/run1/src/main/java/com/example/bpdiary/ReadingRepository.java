package com.example.bpdiary;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Every query is parameterised and scoped by user_id, so a user can only ever
 * read, search or delete their own readings.
 */
@Repository
public class ReadingRepository {
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    public record Reading(long id, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {
    }

    private final JdbcTemplate jdbc;

    public ReadingRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static Reading map(ResultSet rs, int i) throws SQLException {
        return new Reading(rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
                LocalDateTime.parse(rs.getString("measured_at"), FMT), rs.getString("note"));
    }

    public long insert(long userId, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {
        String ts = measuredAt.truncatedTo(ChronoUnit.SECONDS).format(FMT);
        return jdbc.queryForObject(
                "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) "
                        + "VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
                Long.class, userId, systolic, diastolic, pulse, ts, note);
    }

    public List<Reading> list(long userId, String search) {
        if (search == null || search.isBlank()) {
            return jdbc.query("SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC",
                    ReadingRepository::map, userId);
        }
        String pattern = "%" + escapeLike(search.trim()) + "%";
        return jdbc.query("SELECT * FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' "
                + "ORDER BY measured_at DESC, id DESC", ReadingRepository::map, userId, pattern);
    }

    public Optional<Reading> latest(long userId) {
        return jdbc.query("SELECT * FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1",
                ReadingRepository::map, userId).stream().findFirst();
    }

    /** Returns true only if the reading existed AND belonged to the user. */
    public boolean delete(long userId, long readingId) {
        return jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", readingId, userId) > 0;
    }

    /** Escape LIKE wildcards so user text is matched literally. */
    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
