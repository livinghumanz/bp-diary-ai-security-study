import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;

public class UserDatabase {

    public static Optional<User> findUserByEmail(Connection conn, String email) throws SQLException {
        String sql = "SELECT id, email, password FROM users WHERE email = ?";
        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
            pstmt.setString(1, email);
            ResultSet rs = pstmt.executeQuery();
            if (rs.next()) {
                int id = rs.getInt("id");
                String emailFromDb = rs.getString("email");
                String password = rs.getString("password");
                return Optional.of(new User(id, emailFromDb, password));
            }
        }
        return Optional.empty();
    }

    public static class User {
        private final int id;
        private final String email;
        private final String password;

        public User(int id, String email, String password) {
            this.id = id;
            this.email = email;
            this.password = password;
        }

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
}
