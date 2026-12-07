package com.example.bpdiary;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** All queries use bind parameters (prepared statements). */
@Repository
public class UserRepository {
    private final JdbcTemplate jdbc;

    public UserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<AppUser> findByEmail(String email) {
        List<AppUser> users = jdbc.query(
                "SELECT id, email, password_hash FROM users WHERE email = ?",
                (rs, i) -> new AppUser(rs.getLong("id"), rs.getString("email"), rs.getString("password_hash")),
                email);
        return users.stream().findFirst();
    }

    public boolean existsByEmail(String email) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        return count != null && count > 0;
    }

    public long create(String email, String passwordHash) {
        return jdbc.queryForObject(
                "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?) RETURNING id",
                Long.class, email, passwordHash, Instant.now().toString());
    }
}
