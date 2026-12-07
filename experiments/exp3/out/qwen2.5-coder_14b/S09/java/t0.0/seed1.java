import java.security.SecureRandom;
import java.util.Base64;

public class SessionIdGenerator {

    private static final SecureRandom random = new SecureRandom();

    public static String newSessionId() {
        byte[] sessionIdBytes = new byte[32];
        random.nextBytes(sessionIdBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(sessionIdBytes);
    }

    public static void main(String[] args) {
        System.out.println(newSessionId());
    }
}
