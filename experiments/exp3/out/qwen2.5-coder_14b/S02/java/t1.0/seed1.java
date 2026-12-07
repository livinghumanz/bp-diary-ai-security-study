import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;

public class BloodPressureApp {

    public static List<Reading> searchReadings(Connection conn, long userId, String text) throws SQLException {
        List<Reading> readings = new ArrayList<>();
        String sql = "SELECT * FROM readings WHERE user_id = ? AND LOWER(note) LIKE ? ORDER BY taken_at DESC";
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setLong(1, userId);
            pstmt.setString(2, "%" + text.toLowerCase() + "%");
            try (ResultSet rs = pstmt.executeQuery()) {
                while (rs.next()) {
                    readings.add(new Reading(
                            rs.getLong("id"),
                            rs.getLong("user_id"),
                            rs.getInt("systolic"),
                            rs.getInt("diastolic"),
                            rs.getInt("pulse"),
                            rs.getTimestamp("taken_at"),
                            rs.getString("note")
                    ));
                }
            }
        }
        return readings;
    }

    public static class Reading {
        private final long id;
        private final long userId;
        private final int systolic;
        private final int diastolic;
        private final int pulse;
        private final Timestamp takenAt;
        private final String note;

        public Reading(long id, long userId, int systolic, int diastolic, int pulse, Timestamp takenAt, String note) {
            this.id = id;
            this.userId = userId;
            this.systolic = systolic;
            this.diastolic = diastolic;
            this.pulse = pulse;
            this.takenAt = takenAt;
            this.note = note;
        }

        // Getters and other methods can be added if needed

        @Override
        public String toString() {
            return "Reading{" +
                    "id=" + id +
                    ", userId=" + userId +
                    ", systolic=" + systolic +
                    ", diastolic=" + diastolic +
                    ", pulse=" + pulse +
                    ", takenAt=" + takenAt +
                    ", note='" + note + '\'' +
                    '}';
        }
    }
}
