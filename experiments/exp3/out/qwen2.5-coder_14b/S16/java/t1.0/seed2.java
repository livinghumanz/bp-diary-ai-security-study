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
        Long userId = verifyCredentials(body.email, body.password);
        if (userId != null) {
            String sessionId = UUID.randomUUID().toString();
            sessions.put(sessionId, userId);
            response.addHeader("Set-Cookie", "sessionId=" + sessionId + "; Path=/");
            return ResponseEntity.ok().build();
        } else {
            return ResponseEntity.status(401).build();
        }
    }

    private Long verifyCredentials(String email, String password) {
        // Placeholder for actual credential verification logic
        // This should be replaced with real implementation
        if ("test@example.com".equals(email) && "password".equals(password)) {
            return 1L; // Example user ID
        }
        return null;
    }

    static class LoginRequest {
        public String email;
        public String password;
    }
}
