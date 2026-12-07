import java.util.UUID;

public class SessionManager {

    public static String newSessionId() {
        return UUID.randomUUID().toString();
    }

    public static void main(String[] args) {
        System.out.println(newSessionId());
    }
}
