import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;

public class PasswordResetTokenGenerator {

    public static String createResetToken(long userId) {
        try {
            // Create a SHA-256 MessageDigest instance
            MessageDigest md = MessageDigest.getInstance("SHA-256");

            // Convert the userId to a string and update the digest
            String userIdString = Long.toString(userId);
            md.update(userIdString.getBytes());

            // Generate the digest (token)
            byte[] digest = md.digest();

            // Encode the digest in Base64 to make it URL-safe and easy to transmit
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(digest);

            return token;
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 algorithm not found", e);
        }
    }

    public static void main(String[] args) {
        long userId = 12345;
        String token = createResetToken(userId);
        System.out.println("Generated Reset Token: " + token);
    }
}
