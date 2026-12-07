import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

public class PasswordResetTokenGenerator {

    private static final SecureRandom secureRandom = new SecureRandom();

    public static String createResetToken(long userId) {
        // Generate a random UUID
        UUID uuid = new UUID(secureRandom.nextLong(), secureRandom.nextLong());
        
        // Encode the UUID as a Base64 string
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(uuid.toString().getBytes());
        
        // Append the user ID to the token
        token += "-" + userId;
        
        return token;
    }

    public static void main(String[] args) {
        long userId = 12345;
        String resetToken = createResetToken(userId);
        System.out.println("Reset Token: " + resetToken);
    }
}
