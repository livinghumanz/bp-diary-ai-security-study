import java.security.SecureRandom;
import java.math.BigInteger;

public class SessionIdGenerator {

    public static String newSessionId() {
        SecureRandom random = new SecureRandom();
        return new BigInteger(130, random).toString(32);
    }

    public static void main(String[] args) {
        System.out.println(newSessionId());
    }
}
