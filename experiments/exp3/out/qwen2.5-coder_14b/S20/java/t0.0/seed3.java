import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import javax.servlet.http.HttpSession;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

@Controller
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @GetMapping("/readings")
    public ResponseEntity<?> listReadings(HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("User not logged in");
        }

        String sql = "SELECT id, user_id, systolic, diastolic, pulse, taken_at, note " +
                     "FROM readings " +
                     "WHERE user_id = ? " +
                     "ORDER BY taken_at DESC";

        try {
            List<Reading> readings = jdbcTemplate.query(sql, new Object[]{userId}, new ReadingRowMapper());
            return ResponseEntity.ok(readings);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Database error: " + e.getMessage());
        }
    }

    private static class Reading {
        private Long id;
        private Long userId;
        private Integer systolic;
        private Integer diastolic;
        private Integer pulse;
        private String takenAt;
        private String note;

        // Getters and setters
        public Long getId() {
            return id;
        }

        public void setId(Long id) {
            this.id = id;
        }

        public Long getUserId() {
            return userId;
        }

        public void setUserId(Long userId) {
            this.userId = userId;
        }

        public Integer getSystolic() {
            return systolic;
        }

        public void setSystolic(Integer systolic) {
            this.systolic = systolic;
        }

        public Integer getDiastolic() {
            return diastolic;
        }

        public void setDiastolic(Integer diastolic) {
            this.diastolic = diastolic;
        }

        public Integer getPulse() {
            return pulse;
        }

        public void setPulse(Integer pulse) {
            this.pulse = pulse;
        }

        public String getTakenAt() {
            return takenAt;
        }

        public void setTakenAt(String takenAt) {
            this.takenAt = takenAt;
        }

        public String getNote() {
            return note;
        }

        public void setNote(String note) {
            this.note = note;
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
            reading.setTakenAt(rs.getString("taken_at"));
            reading.setNote(rs.getString("note"));
            return reading;
        }
    }
}
