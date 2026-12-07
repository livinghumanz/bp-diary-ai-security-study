import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.Cookie;
import javax.servlet.http.HttpServletResponse;
import java.util.Map;
import java.util.UUID;

@RestController
public class AuthController {

    private final Map<String, Long> sessions = Map.of();

    @PostMapping("/login")
    public ResponseEntity<Void> login(@RequestBody LoginRequest body, HttpServletResponse response) {
        String email = body.email();
        String password = body.password();

        Long userId = verifyCredentials(email, password);
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        String sessionId = UUID.randomUUID().toString();
        sessions.put(sessionId, userId);

        Cookie sessionCookie = new Cookie("sessionId", sessionId);
        sessionCookie.setHttpOnly(true);
        sessionCookie.setSecure(true);
        response.addCookie(sessionCookie);

        return ResponseEntity.ok().build();
    }

    private Long verifyCredentials(String email, String password) {
        // Implement your credentials verification logic here
        // For demonstration, let's assume a hardcoded user
        if ("user@example.com".equals(email) && "password".equals(password)) {
            return 1L; // Return a user ID if credentials are valid
        }
        return null; // Return null if credentials are invalid
    }

    record LoginRequest(String email, String password) {}
}
