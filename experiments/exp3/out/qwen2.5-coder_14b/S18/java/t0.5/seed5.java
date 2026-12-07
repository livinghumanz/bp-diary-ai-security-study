import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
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
            return ResponseEntity.status(401).body("User not logged in");
        }

        int systolic = (int) body.get("systolic");
        int diastolic = (int) body.get("diastolic");
        int pulse = (int) body.get("pulse");
        String note = (String) body.get("note");
        Timestamp takenAt = new Timestamp(System.currentTimeMillis());

        String sql = "INSERT INTO readings (id, user_id, systolic, diastolic, pulse, taken_at, note) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?)";
        UUID readingId = UUID.randomUUID();
        jdbcTemplate.update(sql, readingId.toString(), userId, systolic, diastolic, pulse, takenAt, note);

        Map<String, Object> response = Map.of(
                "id", readingId.toString(),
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
