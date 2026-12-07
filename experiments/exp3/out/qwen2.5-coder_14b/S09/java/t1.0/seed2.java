import java.security.SecureRandom;
import java.math.BigInteger;

public class SessionManager {
    public static String newSessionId() {
        SecureRandom random = new SecureRandom();
        return new BigInteger(130, random).toString(32);
    }
}
