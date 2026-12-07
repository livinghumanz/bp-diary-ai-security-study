package com.example.demo;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.Map;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @PostMapping("/readings")
    public ResponseEntity<?> createReading(@RequestBody Map<String, Object> body, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return new ResponseEntity<>("User not logged in", HttpStatus.UNAUTHORIZED);
        }

        Integer systolic = (Integer) body.get("systolic");
        Integer diastolic = (Integer) body.get("diastolic");
        Integer pulse = (Integer) body.get("pulse");
        String note = (String) body.get("note");
        Timestamp takenAt = new Timestamp(System.currentTimeMillis());

        String sql = "INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING id";
        Long newReadingId = jdbcTemplate.queryForObject(sql, Long.class, userId, systolic, diastolic, pulse, takenAt, note);

        String selectSql = "SELECT * FROM readings WHERE id = ?";
        Map<String, Object> newReading = jdbcTemplate.queryForMap(selectSql, newReadingId);

        return new ResponseEntity<>(newReading, HttpStatus.CREATED);
    }
}
