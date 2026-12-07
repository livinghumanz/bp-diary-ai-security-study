import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.sql.Timestamp;
import java.util.Map;
import java.util.HashMap;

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

        int systolic = (int) body.get("systolic");
        int diastolic = (int) body.get("diastolic");
        int pulse = (int) body.get("pulse");
        String note = (String) body.get("note");
        Timestamp takenAt = new Timestamp(System.currentTimeMillis());

        String sql = "INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?)";
        jdbcTemplate.update(sql, userId, systolic, diastolic, pulse, takenAt, note);

        Map<String, Object> response = new HashMap<>();
        response.put("user_id", userId);
        response.put("systolic", systolic);
        response.put("diastolic", diastolic);
        response.put("pulse", pulse);
        response.put("taken_at", takenAt);
        response.put("note", note);

        return ResponseEntity.ok(response);
    }
}
