import java.sql.*;
import java.util.*;

class Reading {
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
}

public class BloodPressureApp {

    public static List<Reading> searchReadings(Connection conn, long userId, String text) throws SQLException {
        List<Reading> readings = new ArrayList<>();
        String sql = "SELECT * FROM readings WHERE user_id = ? AND LOWER(note) LIKE ? ORDER BY taken_at DESC";

        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setLong(1, userId);
            pstmt.setString(2, "%" + text.toLowerCase() + "%");
            ResultSet rs = pstmt.executeQuery();

            while (rs.next()) {
                long id = rs.getLong("id");
                int systolic = rs.getInt("systolic");
                int diastolic = rs.getInt("diastolic");
                int pulse = rs.getInt("pulse");
                Timestamp takenAt = rs.getTimestamp("taken_at");
                String note = rs.getString("note");

                readings.add(new Reading(id, userId, systolic, diastolic, pulse, takenAt, note));
            }
        }

        return readings;
    }

    public static void main(String[] args) {
        // Example usage
        try (Connection conn = DriverManager.getConnection("jdbc:sqlite:your_database.db")) {
            List<Reading> readings = searchReadings(conn, 1, "urgent");
            for (Reading reading : readings) {
                System.out.println(reading.note);
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }
}
