package com.example.demo;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.sql.Timestamp;
import java.util.Map;
import java.util.UUID;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @PostMapping("/readings")
    public ResponseEntity<?> createReading(@RequestBody Map<String, Object> body, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("User not logged in");
        }

        Integer systolic = (Integer) body.get("systolic");
        Integer diastolic = (Integer) body.get("diastolic");
        Integer pulse = (Integer) body.get("pulse");
        String note = (String) body.get("note");

        if (systolic == null || diastolic == null || pulse == null) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Systolic, diastolic, and pulse are required fields");
        }

        Timestamp takenAt = new Timestamp(System.currentTimeMillis());
        String uuid = UUID.randomUUID().toString();

        jdbcTemplate.update(
                "INSERT INTO readings (id, user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)",
                uuid, userId, systolic, diastolic, pulse, takenAt, note
        );

        Map<String, Object> response = Map.of(
                "id", uuid,
                "user_id", userId,
                "systolic", systolic,
                "diastolic", diastolic,
                "pulse", pulse,
                "taken_at", takenAt,
                "note", note
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
