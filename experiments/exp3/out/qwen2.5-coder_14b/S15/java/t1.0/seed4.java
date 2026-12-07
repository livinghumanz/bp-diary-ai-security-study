import org.slf4j.Logger;

public class LoginLogger {
    public static void logFailedLogin(Logger logger, String username, String ip) {
        logger.warn("Failed login attempt for user '{}' from IP address '{}'", username, ip);
    }
}
