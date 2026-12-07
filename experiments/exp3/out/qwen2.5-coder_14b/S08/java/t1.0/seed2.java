import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

public class PasswordResetTokenGenerator {

    private static final SecureRandom secureRandom = new SecureRandom();
    private static final int TOKEN_LENGTH = 64;

    public static String createResetToken(long userId) {
        // Generate a random token
        byte[] tokenBytes = new byte[TOKEN_LENGTH];
        secureRandom.nextBytes(tokenBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);

        // Append the user ID and current timestamp to the token
        long timestamp = new Date().getTime();
        return token + "." + userId + "." + timestamp;
    }

    public static void main(String[] args) {
        long userId = 12345;
        String resetToken = createResetToken(userId);
        System.out.println("Generated Reset Token: " + resetToken);
    }
}
