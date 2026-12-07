import java.sql.*;
import java.util.Optional;

public class UserService {

    public static class User {
        private int id;
        private String email;
        private String password;

        public User(int id, String email, String password) {
            this.id = id;
            this.email = email;
            this.password = password;
        }

        // Getters and setters (if needed)

        public int getId() {
            return id;
        }

        public String getEmail() {
            return email;
        }

        public String getPassword() {
            return password;
        }
    }

    public static Optional<User> findUserByEmail(Connection conn, String email) throws SQLException {
        String query = "SELECT id, email, password FROM users WHERE email = ?";
        try (PreparedStatement stmt = conn.prepareStatement(query)) {
            stmt.setString(1, email);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    int id = rs.getInt("id");
                    String foundEmail = rs.getString("email");
                    String password = rs.getString("password");
                    return Optional.of(new User(id, foundEmail, password));
                }
            }
        }
        return Optional.empty();
    }
}
