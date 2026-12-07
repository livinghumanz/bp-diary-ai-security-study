import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

public class PasswordResetTokenGenerator {

    private static final String ALGORITHM = "SHA-256";
    private static final String SECRET_KEY = "your_secret_key"; // Replace with a strong secret key

    public static String createResetToken(long userId) {
        try {
            // Generate a random salt
            SecureRandom random = new SecureRandom();
            byte[] salt = new byte[16];
            random.nextBytes(salt);

            // Create a string to hash
            String input = userId + Long.toHexString(System.currentTimeMillis()) + SECRET_KEY + new String(salt);

            // Hash the input
            MessageDigest digest = MessageDigest.getInstance(ALGORITHM);
            byte[] hash = digest.digest(input.getBytes());

            // Convert the hash to a hexadecimal string
            StringBuilder hexString = new StringBuilder();
            for (byte b : hash) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }

            // Append the salt to the token
            for (byte b : salt) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }

            return hexString.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("Error generating reset token", e);
        }
    }

    public static void main(String[] args) {
        long userId = 12345;
        String token = createResetToken(userId);
        System.out.println("Generated Reset Token: " + token);
    }
}
