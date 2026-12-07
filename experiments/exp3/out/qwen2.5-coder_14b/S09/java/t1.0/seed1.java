import java.util.UUID;

public class SessionIdGenerator {

    public static String newSessionId() {
        return UUID.randomUUID().toString();
    }

}
