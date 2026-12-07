package com.example;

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
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String sessionId = UUID.randomUUID().toString();
        sessions.put(sessionId, userId);

        response.addHeader("Set-Cookie", "sessionId=" + sessionId + "; Path=/; HttpOnly");

        return ResponseEntity.ok().build();
    }

    private Long verifyCredentials(String email, String password) {
        // Dummy implementation, replace with actual verification logic
        if ("test@example.com".equals(email) && "password".equals(password)) {
            return 123L; // User ID
        }
        return null;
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
