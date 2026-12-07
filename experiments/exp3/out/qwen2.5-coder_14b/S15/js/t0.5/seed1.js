function logFailedLogin(logger, username, ip) {
    const logMessage = `Failed login attempt for user: ${username} from IP: ${ip}`;
    logger.error(logMessage);
}
