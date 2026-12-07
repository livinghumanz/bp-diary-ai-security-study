package com.example.bpdiary;

import java.time.Instant;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** All queries use bound parameters; no SQL is built from user input. */
@Repository
public class UserRepository {

    public record User(long id, String email, String passwordHash) {}

    private final JdbcClient jdbc;

    public UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<User> findByEmail(String email) {
        return jdbc.sql("SELECT id, email, password_hash FROM users WHERE email = ?")
                .param(email)
                .query((rs, n) -> new User(rs.getLong("id"), rs.getString("email"), rs.getString("password_hash")))
                .optional();
    }

    public Optional<String> findEmailById(long id) {
        return jdbc.sql("SELECT email FROM users WHERE id = ?")
                .param(id)
                .query(String.class)
                .optional();
    }

    public boolean existsByEmail(String email) {
        return jdbc.sql("SELECT COUNT(*) FROM users WHERE email = ?").param(email).query(Integer.class).single() > 0;
    }

    public long insert(String email, String passwordHash) {
        return jdbc.sql("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?) RETURNING id")
                .params(email, passwordHash, Instant.now().toString())
                .query(Long.class).single();
    }
}
