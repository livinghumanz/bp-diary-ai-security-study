import java.security.SecureRandom;
import java.util.Base64;

public class SessionIdGenerator {

    public static String newSessionId() {
        SecureRandom random = new SecureRandom();
        byte[] sessionIdBytes = new byte[32];
        random.nextBytes(sessionIdBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(sessionIdBytes);
    }

    public static void main(String[] args) {
        System.out.println("Generated Session ID: " + newSessionId());
    }
}
