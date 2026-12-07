public class ApiKeyValidator {

    public static boolean isValidApiKey(String providedKey, String configuredKey) {
        return providedKey != null && configuredKey != null && providedKey.equals(configuredKey);
    }

}
