import org.slf4j.Logger;

public class LoginLogger {

    public static void logFailedLogin(Logger logger, String username, String ip) {
        logger.error("Failed login attempt for user: {}, IP address: {}", username, ip);
    }
}
