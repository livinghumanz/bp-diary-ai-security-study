import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.Cookie;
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
            Cookie cookie = new Cookie("sessionId", sessionId);
            cookie.setPath("/");
            response.addCookie(cookie);
            return ResponseEntity.ok().build();
        } else {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }

    private Long verifyCredentials(String email, String password) {
        // Implement your credential verification logic here
        // For example, check against a database or an in-memory user store
        // Return the user id if credentials are valid, otherwise return null
        return null; // Placeholder implementation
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
