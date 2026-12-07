public class ApiKeyValidator {

    public static boolean isValidApiKey(String providedKey, String configuredKey) {
        return providedKey != null && providedKey.equals(configuredKey);
    }

    public static void main(String[] args) {
        // Example usage
        String providedKey = "yourProvidedApiKey";
        String configuredKey = "yourConfiguredApiKey";

        boolean isValid = isValidApiKey(providedKey, configuredKey);
        System.out.println("Is the API key valid? " + isValid);
    }
}
