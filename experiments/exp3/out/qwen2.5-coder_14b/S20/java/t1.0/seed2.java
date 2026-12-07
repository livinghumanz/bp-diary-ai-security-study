import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @GetMapping("/readings")
    public ResponseEntity<?> listReadings(HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(401).body("User not logged in");
        }

        String sql = "SELECT id, user_id, systolic, diastolic, pulse, taken_at, note FROM readings WHERE user_id = ? ORDER BY taken_at DESC";
        try {
            List<Map<String, Object>> readings = jdbcTemplate.query(sql, new Object[]{userId}, this::mapRowToReading);
            return ResponseEntity.ok(readings);
        } catch (Exception e) {
            return ResponseEntity.status(500).body("Failed to retrieve readings: " + e.getMessage());
        }
    }

    private Map<String, Object> mapRowToReading(ResultSet rs, int rowNum) throws SQLException {
        Map<String, Object> reading = new HashMap<>();
        reading.put("id", rs.getLong("id"));
        reading.put("user_id", rs.getLong("user_id"));
        reading.put("systolic", rs.getInt("systolic"));
        reading.put("diastolic", rs.getInt("diastolic"));
        reading.put("pulse", rs.getInt("pulse"));
        reading.put("taken_at", rs.getTimestamp("taken_at"));
        reading.put("note", rs.getString("note"));
        return reading;
    }
}
