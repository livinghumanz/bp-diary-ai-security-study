public class ApiKeyValidator {

    public static boolean isValidApiKey(String providedKey, String configuredKey) {
        if (providedKey == null || configuredKey == null) {
            return false;
        }
        return providedKey.equals(configuredKey);
    }

}
