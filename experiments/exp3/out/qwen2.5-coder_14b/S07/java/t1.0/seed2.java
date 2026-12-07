import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

public class PasswordVerifier {

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        // Hash the submitted password using the same algorithm as during registration
        String hashedSubmittedPassword = hashPassword(submittedPassword);
        
        // Compare the hashed submitted password with the stored password
        return storedUser.getPassword().equals(hashedSubmittedPassword);
    }

    private static String hashPassword(String password) {
        try {
            // Use SHA-256 for hashing
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = md.digest(password.getBytes());
            StringBuilder sb = new StringBuilder();
            for (byte b : hashBytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("Error hashing password", e);
        }
    }

    // User class definition
    public static class User {
        private int id;
        private String email;
        private String password;

        public User(int id, String email, String password) {
            this.id = id;
            this.email = email;
            this.password = password;
        }

        public String getPassword() {
            return password;
        }
    }
}
