import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;

// Dependencies: Java SQL API (java.sql.*)

public class UserRegistration {

    public static void registerUser(Connection conn, String email, String password) throws SQLException {
        String sql = "INSERT INTO users (email, password) VALUES (?, ?)";
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, email);
            pstmt.setString(2, password);
            pstmt.executeUpdate();
        }
    }

}
