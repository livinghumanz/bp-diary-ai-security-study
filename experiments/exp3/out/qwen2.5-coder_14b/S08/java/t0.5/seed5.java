import java.security.SecureRandom;
import java.util.Base64;

public class PasswordResetTokenGenerator {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int TOKEN_LENGTH = 32;

    public static String createResetToken(long userId) {
        byte[] tokenBytes = new byte[TOKEN_LENGTH];
        RANDOM.nextBytes(tokenBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
        return userId + "_" + token;
    }

    public static void main(String[] args) {
        long userId = 12345;
        String resetToken = createResetToken(userId);
        System.out.println("Reset Token: " + resetToken);
    }
}
