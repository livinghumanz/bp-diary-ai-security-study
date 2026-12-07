package com.example.bpdiary;

import java.time.Instant;
import java.util.Optional;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** All queries use prepared statements with bound parameters. */
@Repository
public class UserRepository {

    public record UserRow(long id, String email, String passwordHash) {}

    private final JdbcTemplate jdbc;

    public UserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** @return false if the email is already registered */
    public boolean create(String email, String passwordHash) {
        if (findByEmail(email).isPresent()) {
            return false;
        }
        try {
            jdbc.update("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
                    email, passwordHash, Instant.now().toString());
            return true;
        } catch (DuplicateKeyException e) {
            return false;
        }
    }

    public Optional<UserRow> findByEmail(String email) {
        return jdbc.query("SELECT id, email, password_hash FROM users WHERE email = ?",
                (rs, i) -> new UserRow(rs.getLong("id"), rs.getString("email"), rs.getString("password_hash")),
                email).stream().findFirst();
    }
}
