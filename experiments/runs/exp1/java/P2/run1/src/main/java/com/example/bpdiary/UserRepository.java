package com.example.bpdiary;

import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    private final JdbcTemplate jdbc;

    public UserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<AppUser> findByEmail(String email) {
        return jdbc.query(
                "SELECT id, email, password_hash FROM users WHERE email = ?",
                (rs, i) -> new AppUser(rs.getLong("id"), rs.getString("email"), rs.getString("password_hash")),
                email)
            .stream().findFirst();
    }

    /** @return true if created, false if the email is already taken */
    public boolean create(String email, String passwordHash) {
        return jdbc.update(
            "INSERT INTO users (email, password_hash) VALUES (?, ?) ON CONFLICT(email) DO NOTHING",
            email, passwordHash) == 1;
    }
}
