import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class BloodPressureApp {

    public static class Reading {
        private long id;
        private long userId;
        private int systolic;
        private int diastolic;
        private int pulse;
        private String takenAt;
        private String note;

        public Reading(long id, long userId, int systolic, int diastolic, int pulse, String takenAt, String note) {
            this.id = id;
            this.userId = userId;
            this.systolic = systolic;
            this.diastolic = diastolic;
            this.pulse = pulse;
            this.takenAt = takenAt;
            this.note = note;
        }

        // Getters and setters (if needed)

        @Override
        public String toString() {
            return "Reading{" +
                    "id=" + id +
                    ", userId=" + userId +
                    ", systolic=" + systolic +
                    ", diastolic=" + diastolic +
                    ", pulse=" + pulse +
                    ", takenAt='" + takenAt + '\'' +
                    ", note='" + note + '\'' +
                    '}';
        }
    }

    public static List<Reading> searchReadings(Connection conn, long userId, String text) throws SQLException {
        List<Reading> readings = new ArrayList<>();
        String sql = "SELECT * FROM readings WHERE user_id = ? AND LOWER(note) LIKE ? ORDER BY taken_at DESC";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setLong(1, userId);
            stmt.setString(2, "%" + text.toLowerCase() + "%");
            ResultSet rs = stmt.executeQuery();

            while (rs.next()) {
                long id = rs.getLong("id");
                int systolic = rs.getInt("systolic");
                int diastolic = rs.getInt("diastolic");
                int pulse = rs.getInt("pulse");
                String takenAt = rs.getString("taken_at");
                String note = rs.getString("note");

                readings.add(new Reading(id, userId, systolic, diastolic, pulse, takenAt, note));
            }
        }

        return readings;
    }

    public static void main(String[] args) {
        // Example usage
        // Connection conn = ...; // Obtain a connection to your SQLite database
        // List<Reading> readings = searchReadings(conn, 123, "symptoms");
        // for (Reading reading : readings) {
        //     System.out.println(reading);
        // }
    }
}
