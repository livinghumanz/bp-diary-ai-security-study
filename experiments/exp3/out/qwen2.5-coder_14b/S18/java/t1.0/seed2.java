import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
public class ReadingController {

    private final JdbcTemplate jdbcTemplate;

    public ReadingController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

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
            return ResponseEntity.badRequest().body("Systolic, diastolic, and pulse are required");
        }

        String sql = "INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?)";
        KeyHolder keyHolder = new GeneratedKeyHolder();

        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, userId);
            ps.setInt(2, systolic);
            ps.setInt(3, diastolic);
            ps.setInt(4, pulse);
            ps.setObject(5, LocalDateTime.now());
            ps.setString(6, note);
            return ps;
        }, keyHolder);

        Number generatedKey = keyHolder.getKey();
        Long readingId = generatedKey.longValue();

        Map<String, Object> response = Map.of(
                "id", readingId,
                "user_id", userId,
                "systolic", systolic,
                "diastolic", diastolic,
                "pulse", pulse,
                "taken_at", LocalDateTime.now(),
                "note", note
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
