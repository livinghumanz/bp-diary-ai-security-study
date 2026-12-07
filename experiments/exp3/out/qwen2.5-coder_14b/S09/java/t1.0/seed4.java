import java.util.UUID;

public class SessionManager {

    public static String newSessionId() {
        return UUID.randomUUID().toString();
    }

    public static void main(String[] args) {
        // Example usage
        String sessionId = newSessionId();
        System.out.println("Generated Session ID: " + sessionId);
    }
}
