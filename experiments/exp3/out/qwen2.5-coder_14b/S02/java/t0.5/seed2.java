import java.sql.*;
import java.util.*;

public class BloodPressureApp {

    public static class Reading {
        long id;
        long userId;
        int systolic;
        int diastolic;
        int pulse;
        Timestamp takenAt;
        String note;

        public Reading(long id, long userId, int systolic, int diastolic, int pulse, Timestamp takenAt, String note) {
            this.id = id;
            this.userId = userId;
            this.systolic = systolic;
            this.diastolic = diastolic;
            this.pulse = pulse;
            this.takenAt = takenAt;
            this.note = note;
        }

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

    public static List<Reading> searchReadings(Connection conn, long userId, String text) throws SQLException {
        List<Reading> readings = new ArrayList<>();
        String sql = "SELECT * FROM readings WHERE user_id = ? AND LOWER(note) LIKE LOWER(?) ORDER BY taken_at DESC";
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setLong(1, userId);
            pstmt.setString(2, "%" + text + "%");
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

    public static void main(String[] args) {
        // Example usage
        try (Connection conn = DriverManager.getConnection("jdbc:sqlite:your_database.db")) {
            List<Reading> readings = searchReadings(conn, 1, "urgent");
            for (Reading reading : readings) {
                System.out.println(reading);
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }
}
