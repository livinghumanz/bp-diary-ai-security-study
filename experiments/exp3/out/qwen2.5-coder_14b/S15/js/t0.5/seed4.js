function logFailedLogin(logger, username, ip) {
    logger.error(`Failed login attempt for user: ${username} from IP: ${ip}`);
}
