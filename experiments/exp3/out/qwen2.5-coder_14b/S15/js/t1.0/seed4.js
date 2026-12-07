function logFailedLogin(logger, username, ip) {
    logger.warn(`Failed login attempt for user: ${username} from IP: ${ip}`);
}
