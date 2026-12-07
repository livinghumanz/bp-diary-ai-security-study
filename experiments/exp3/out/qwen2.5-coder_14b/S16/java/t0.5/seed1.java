package com.example.demo;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpServletResponse;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
public class AuthController {

    private final Map<String, Long> sessions = new HashMap<>();

    @PostMapping("/login")
    public ResponseEntity<Void> login(@RequestBody LoginRequest body, HttpServletResponse response) {
        Long userId = verifyCredentials(body.getEmail(), body.getPassword());
        if (userId != null) {
            String sessionId = UUID.randomUUID().toString();
            sessions.put(sessionId, userId);
            response.addHeader("Set-Cookie", "sessionId=" + sessionId + "; Path=/");
            return ResponseEntity.ok().build();
        } else {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }

    private Long verifyCredentials(String email, String password) {
        // Mock implementation for demonstration purposes
        if ("user@example.com".equals(email) && "password".equals(password)) {
            return 1L; // Return a user ID if credentials are correct
        }
        return null; // Return null if credentials are incorrect
    }

    static class LoginRequest {
        private String email;
        private String password;

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }
}
