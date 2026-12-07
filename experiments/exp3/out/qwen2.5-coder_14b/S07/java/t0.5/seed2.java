import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

public class PasswordVerifier {

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        try {
            // Hash the submitted password using the same algorithm as during registration
            String hashedSubmittedPassword = hashPassword(submittedPassword);
            // Compare the hashed submitted password with the stored hashed password
            return hashedSubmittedPassword.equals(storedUser.getPassword());
        } catch (NoSuchAlgorithmException e) {
            // Log the exception or handle it as needed
            e.printStackTrace();
            return false;
        }
    }

    private static String hashPassword(String password) throws NoSuchAlgorithmException {
        // Use a strong hashing algorithm like SHA-256
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] hashedBytes = md.digest(password.getBytes());
        // Convert the byte array to a hexadecimal string
        StringBuilder hexString = new StringBuilder();
        for (byte b : hashedBytes) {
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

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}
