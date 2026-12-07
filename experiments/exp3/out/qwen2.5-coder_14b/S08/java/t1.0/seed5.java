import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

public class PasswordResetTokenGenerator {

    public static String createResetToken(long userId) {
        // Generate a random UUID as the base of the token
        String baseToken = UUID.randomUUID().toString();
        
        // Combine the user ID with the random UUID
        String combinedToken = userId + ":" + baseToken;
        
        // Encode the combined token using Base64
        byte[] encodedBytes = Base64.getEncoder().encode(combinedToken.getBytes());
        
        // Return the encoded token as a string
        return new String(encodedBytes);
    }

    public static void main(String[] args) {
        long userId = 12345; // Example user ID
        String resetToken = createResetToken(userId);
        System.out.println("Reset Token: " + resetToken);
    }
}
