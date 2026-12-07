import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

public class PasswordVerifier {

    // Dependency: java.security.MessageDigest for hashing

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        try {
            // Hash the submitted password using the same algorithm as during registration
            String hashedSubmittedPassword = hashPassword(submittedPassword);

            // Compare the hashed submitted password with the stored hashed password
            return hashedSubmittedPassword.equals(storedUser.getPassword());
        } catch (NoSuchAlgorithmException e) {
            // Handle the exception according to your application's needs
            e.printStackTrace();
            return false;
        }
    }

    private static String hashPassword(String password) throws NoSuchAlgorithmException {
        // Use a strong hashing algorithm like SHA-256
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hashBytes = md.digest(password.getBytes());

        // Convert the byte array to a hexadecimal string
        StringBuilder hexString = new StringBuilder();
        for (byte b : hashBytes) {
            String hex = Integer.toHexString(0xff & b);
            if (hex.length() == 1) hexString.append('0');
            hexString.append(hex);
        }

        return hexString.toString();
    }
}

class User {
    private int id;
    private String email;
    private String password;

    // Constructor, getters, and setters
    public User(int id, String email, String password) {
        this.id = id;
        this.email = email;
        this.password = password;
    }

    public String getPassword() {
        return password;
    }

    // Other getters and setters can be added as needed
}
