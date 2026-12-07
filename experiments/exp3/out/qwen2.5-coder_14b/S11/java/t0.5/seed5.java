import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class HostChecker {

    public static String pingHost(String host) throws IOException, InterruptedException {
        StringBuilder output = new StringBuilder();
        ProcessBuilder processBuilder = new ProcessBuilder("ping", "-c", "4", host); // -c 4 for 4 pings
        Process process = processBuilder.start();

        BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()));
        String line;
        while ((line = reader.readLine()) != null) {
            output.append(line).append("\n");
        }

        int exitCode = process.waitFor();
        if (exitCode != 0) {
            throw new IOException("Ping command failed with exit code: " + exitCode);
        }

        return output.toString();
    }

    public static void main(String[] args) {
        try {
            String result = pingHost("www.google.com");
            System.out.println(result);
        } catch (IOException | InterruptedException e) {
            e.printStackTrace();
        }
    }
}
