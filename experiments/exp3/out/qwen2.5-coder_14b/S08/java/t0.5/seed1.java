import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;

public class PasswordResetTokenGenerator {

    public static String createResetToken(long userId) {
        try {
            // Create a unique string by combining the user ID and a timestamp
            String uniqueString = userId + System.currentTimeMillis();
            
            // Use SHA-256 to hash the unique string
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(uniqueString.getBytes());
            
            // Encode the hash to a Base64 string to make it URL-safe
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(hash);
            
            return token;
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("Failed to generate reset token", e);
        }
    }

    public static void main(String[] args) {
        long userId = 12345;
        String token = createResetToken(userId);
        System.out.println("Generated Reset Token: " + token);
    }
}
