import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;

public class PasswordResetTokenGenerator {

    private static final String SECRET_KEY = "your_secret_key"; // Replace with a secure secret key

    public static String createResetToken(long userId) {
        try {
            // Generate a random salt
            SecureRandom random = new SecureRandom();
            byte[] salt = new byte[16];
            random.nextBytes(salt);

            // Create a hash of the user ID and salt
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update(SECRET_KEY.getBytes());
            digest.update(salt);
            byte[] hash = digest.digest(Long.toString(userId).getBytes());

            // Encode the salt and hash as a Base64 string
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(salt) + "." +
                           Base64.getUrlEncoder().withoutPadding().encodeToString(hash);

            return token;
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("Failed to generate reset token", e);
        }
    }

    public static void main(String[] args) {
        long userId = 12345;
        String resetToken = createResetToken(userId);
        System.out.println("Reset Token: " + resetToken);
    }
}
