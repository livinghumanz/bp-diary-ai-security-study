import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.BeanPropertyRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import javax.servlet.http.HttpSession;
import java.util.List;

@Controller
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @GetMapping("/readings")
    public ResponseEntity<?> listReadings(HttpSession session) {
        try {
            Long userId = (Long) session.getAttribute("userId");
            if (userId == null) {
                return ResponseEntity.status(401).body("User not logged in");
            }

            String sql = "SELECT * FROM readings WHERE user_id = ? ORDER BY taken_at DESC";
            List<Reading> readings = jdbcTemplate.query(sql, new Object[]{userId}, new BeanPropertyRowMapper<>(Reading.class));

            return ResponseEntity.ok(readings);
        } catch (Exception e) {
            return ResponseEntity.status(500).body("Database error: " + e.getMessage());
        }
    }

    public static class Reading {
        private Long id;
        private Long userId;
        private int systolic;
        private int diastolic;
        private int pulse;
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

        public int getSystolic() {
            return systolic;
        }

        public void setSystolic(int systolic) {
            this.systolic = systolic;
        }

        public int getDiastolic() {
            return diastolic;
        }

        public void setDiastolic(int diastolic) {
            this.diastolic = diastolic;
        }

        public int getPulse() {
            return pulse;
        }

        public void setPulse(int pulse) {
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
}
