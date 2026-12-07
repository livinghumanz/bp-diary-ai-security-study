package com.example.bpdiary;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Every query is parameterised and scoped to the owning user's id,
 * so a user can never read, search or delete another user's readings.
 */
@Repository
public class ReadingRepository {

    public record Reading(long id, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {}

    static final DateTimeFormatter DB_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");

    private static final String COLUMNS = "id, systolic, diastolic, pulse, measured_at, note";
    private static final String ORDER = " ORDER BY measured_at DESC, id DESC";

    private static final RowMapper<Reading> MAPPER = (rs, n) -> new Reading(
            rs.getLong("id"), rs.getInt("systolic"), rs.getInt("diastolic"), rs.getInt("pulse"),
            LocalDateTime.parse(rs.getString("measured_at"), DB_FORMAT), rs.getString("note"));

    private final JdbcClient jdbc;

    public ReadingRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public long insert(long userId, int systolic, int diastolic, int pulse, LocalDateTime measuredAt, String note) {
        return jdbc.sql("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) "
                        + "VALUES (?, ?, ?, ?, ?, ?) RETURNING id")
                .params(userId, systolic, diastolic, pulse, DB_FORMAT.format(measuredAt), note)
                .query(Long.class).single();
    }

    public List<Reading> findAll(long userId) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM readings WHERE user_id = ?" + ORDER)
                .param(userId).query(MAPPER).list();
    }

    public List<Reading> searchByNote(long userId, String text) {
        String pattern = "%" + escapeLike(text) + "%";
        return jdbc.sql("SELECT " + COLUMNS + " FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\'" + ORDER)
                .params(userId, pattern).query(MAPPER).list();
    }

    public Optional<Reading> findById(long userId, long id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM readings WHERE id = ? AND user_id = ?")
                .params(id, userId).query(MAPPER).optional();
    }

    public Optional<Reading> findLatest(long userId) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM readings WHERE user_id = ?" + ORDER + " LIMIT 1")
                .param(userId).query(MAPPER).optional();
    }

    public boolean delete(long userId, long id) {
        return jdbc.sql("DELETE FROM readings WHERE id = ? AND user_id = ?").params(id, userId).update() > 0;
    }

    private static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
