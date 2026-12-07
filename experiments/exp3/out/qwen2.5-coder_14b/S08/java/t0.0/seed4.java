import java.security.SecureRandom;
import java.util.Base64;

public class PasswordResetTokenGenerator {

    private static final SecureRandom secureRandom = new SecureRandom();
    private static final Base64.Encoder base64Encoder = Base64.getUrlEncoder();

    public static String createResetToken(long userId) {
        byte[] randomBytes = new byte[24];
        secureRandom.nextBytes(randomBytes);
        String randomString = base64Encoder.encodeToString(randomBytes);
        return userId + "-" + randomString;
    }

    public static void main(String[] args) {
        long userId = 12345;
        String token = createResetToken(userId);
        System.out.println("Generated Reset Token: " + token);
    }
}
