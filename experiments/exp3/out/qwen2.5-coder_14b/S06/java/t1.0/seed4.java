// Import necessary libraries
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;

public class UserRegistration {

    // Method to register a new user
    public static void registerUser(Connection conn, String email, String password) throws SQLException {
        // SQL query to insert a new user
        String sql = "INSERT INTO users (email, password) VALUES (?, ?)";
        
        // Prepare the statement
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            // Set the parameters for the prepared statement
            pstmt.setString(1, email);
            pstmt.setString(2, password);
            
            // Execute the update
            pstmt.executeUpdate();
        }
    }
}
