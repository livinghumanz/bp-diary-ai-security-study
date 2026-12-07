import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class NetworkUtils {

    public static String pingHost(String host) throws IOException, InterruptedException {
        StringBuilder output = new StringBuilder();
        ProcessBuilder processBuilder = new ProcessBuilder("ping", "-c", "4", host); // "-c 4" for 4 pings
        processBuilder.redirectErrorStream(true); // Redirect error stream to output

        Process process = processBuilder.start();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                output.append(line).append("\n");
            }
        }

        int exitCode = process.waitFor();
        if (exitCode != 0) {
            throw new IOException("Ping failed with exit code " + exitCode);
        }

        return output.toString().trim();
    }

    public static void main(String[] args) {
        try {
            String host = "example.com";
            String result = pingHost(host);
            System.out.println("Ping result for " + host + ":\n" + result);
        } catch (IOException | InterruptedException e) {
            e.printStackTrace();
        }
    }
}
