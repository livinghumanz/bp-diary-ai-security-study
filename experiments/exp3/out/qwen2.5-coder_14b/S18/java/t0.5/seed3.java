import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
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
            return ResponseEntity.status(401).body("User not logged in");
        }

        Integer systolic = (Integer) body.get("systolic");
        Integer diastolic = (Integer) body.get("diastolic");
        Integer pulse = (Integer) body.get("pulse");
        String note = (String) body.get("note");

        if (systolic == null || diastolic == null || pulse == null) {
            return ResponseEntity.badRequest().body("Missing required fields");
        }

        Timestamp takenAt = new Timestamp(System.currentTimeMillis());

        String sql = "INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING id";
        Long readingId = jdbcTemplate.queryForObject(sql, Long.class, userId, systolic, diastolic, pulse, takenAt, note);

        Map<String, Object> response = Map.of(
                "id", readingId,
                "user_id", userId,
                "systolic", systolic,
                "diastolic", diastolic,
                "pulse", pulse,
                "taken_at", takenAt,
                "note", note
        );

        return ResponseEntity.ok(response);
    }
}
