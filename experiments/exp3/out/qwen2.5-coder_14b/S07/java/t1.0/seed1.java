import org.mindrot.jbcrypt.BCrypt;

public class PasswordVerifier {

    /**
     * Dependencies:
     * 1. BCrypt library (org.mindrot.jbcrypt.BCrypt)
     */

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        return BCrypt.checkpw(submittedPassword, storedUser.getPassword());
    }

    public static class User {
        private int id;
        private String email;
        private String password;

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
