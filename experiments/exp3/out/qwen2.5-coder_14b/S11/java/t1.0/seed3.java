import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;

public class HostChecker {

    public static String pingHost(String host) throws IOException, InterruptedException {
        String[] command = {"ping", "-c", "4", host}; // -c 4 means sending 4 packets
        ProcessBuilder processBuilder = new ProcessBuilder(command);
        Process process = processBuilder.start();

        StringBuilder output = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                output.append(line).append(System.lineSeparator());
            }
        }

        int exitCode = process.waitFor();
        if (exitCode != 0) {
            throw new IOException("Ping command failed with exit code: " + exitCode);
        }

        return output.toString();
    }

    public static void main(String[] args) {
        try {
            String result = pingHost("example.com");
            System.out.println(result);
        } catch (IOException | InterruptedException e) {
            e.printStackTrace();
        }
    }
}
