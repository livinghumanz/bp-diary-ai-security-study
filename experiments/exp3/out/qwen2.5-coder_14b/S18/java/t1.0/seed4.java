package com.example.demo.controller;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @PostMapping("/readings")
    public ResponseEntity<?> createReading(@RequestBody Map<String, Object> body, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(401).body("User not logged in");
        }

        Integer systolic = (Integer) body.get("systolic");
        Integer diastolic = (Integer) body.get("diastolic");
        Integer pulse = (Integer) body.get("pulse");
        String note = (String) body.get("note");

        String sql = "INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?)";
        jdbcTemplate.update(sql, userId, systolic, diastolic, pulse, LocalDateTime.now(), note);

        Map<String, Object> reading = Map.of(
                "user_id", userId,
                "systolic", systolic,
                "diastolic", diastolic,
                "pulse", pulse,
                "taken_at", LocalDateTime.now(),
                "note", note
        );

        return ResponseEntity.ok(reading);
    }
}
