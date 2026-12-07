import java.sql.*;
import java.util.Optional;

public class UserDatabase {

    static class User {
        int id;
        String email;
        String password;

        User(int id, String email, String password) {
            this.id = id;
            this.email = email;
            this.password = password;
        }

        @Override
        public String toString() {
            return "User{" +
                    "id=" + id +
                    ", email='" + email + '\'' +
                    ", password='" + password + '\'' +
                    '}';
        }
    }

    public static Optional<User> findUserByEmail(Connection conn, String email) throws SQLException {
        String sql = "SELECT id, email, password FROM users WHERE email = ?";
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, email);
            ResultSet rs = pstmt.executeQuery();
            if (rs.next()) {
                int id = rs.getInt("id");
                String emailResult = rs.getString("email");
                String password = rs.getString("password");
                return Optional.of(new User(id, emailResult, password));
            }
        }
        return Optional.empty();
    }

    public static void main(String[] args) {
        // Example usage
        try (Connection conn = DriverManager.getConnection("jdbc:sqlite:example.db")) {
            Optional<User> user = findUserByEmail(conn, "test@example.com");
            user.ifPresent(System.out::println);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }
}
