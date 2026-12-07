package com.example.demo.controller;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Void> deleteReading(@PathVariable long id, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String sql = "SELECT user_id FROM readings WHERE id = ?";
        Long readingUserId = jdbcTemplate.queryForObject(sql, new Object[]{id}, Long.class);

        if (readingUserId == null || !readingUserId.equals(userId)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        String deleteSql = "DELETE FROM readings WHERE id = ?";
        jdbcTemplate.update(deleteSql, id);

        return ResponseEntity.noContent().build();
    }
}
