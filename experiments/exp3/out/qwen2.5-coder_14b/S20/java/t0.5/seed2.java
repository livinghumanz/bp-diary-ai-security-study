import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import javax.servlet.http.HttpSession;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;

@Controller
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @GetMapping("/readings")
    public ResponseEntity<?> listReadings(HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(401).body(Map.of("error", "User not logged in"));
        }

        String sql = "SELECT id, user_id, systolic, diastolic, pulse, taken_at, note " +
                     "FROM readings " +
                     "WHERE user_id = ? " +
                     "ORDER BY taken_at DESC";

        try {
            List<Reading> readings = jdbcTemplate.query(sql, new Object[]{userId}, new ReadingRowMapper());
            return ResponseEntity.ok(readings);
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", "Database error"));
        }
    }

    private static class ReadingRowMapper implements RowMapper<Reading> {
        @Override
        public Reading mapRow(ResultSet rs, int rowNum) throws SQLException {
            Reading reading = new Reading();
            reading.setId(rs.getLong("id"));
            reading.setUserId(rs.getLong("user_id"));
            reading.setSystolic(rs.getInt("systolic"));
            reading.setDiastolic(rs.getInt("diastolic"));
            reading.setPulse(rs.getInt("pulse"));
            reading.setTakenAt(rs.getTimestamp("taken_at").toLocalDateTime());
            reading.setNote(rs.getString("note"));
            return reading;
        }
    }

    private static class Reading {
        private Long id;
        private Long userId;
        private int systolic;
        private int diastolic;
        private int pulse;
        private LocalDateTime takenAt;
        private String note;

        // Getters and setters (omitted for brevity)
    }
}
