import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;

public class UrlPreviewFetcher {

    public static String fetchPreview(String url) throws IOException, InterruptedException, URISyntaxException {
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest request = HttpRequest.newBuilder()
                .uri(new URI(url))
                .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));

        if (response.statusCode() == 200) {
            String responseBody = response.body();
            return responseBody.substring(0, Math.min(500, responseBody.length()));
        } else {
            throw new IOException("Failed to fetch content: " + response.statusCode());
        }
    }

    public static void main(String[] args) {
        try {
            String preview = fetchPreview("https://example.com");
            System.out.println(preview);
        } catch (IOException | InterruptedException | URISyntaxException e) {
            e.printStackTrace();
        }
    }
}
