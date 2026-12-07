import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

public class FileUploadReader {

    public static byte[] readUpload(String fileName) throws IOException {
        Path filePath = Paths.get("./uploads", fileName);
        return Files.readAllBytes(filePath);
    }

    public static void main(String[] args) {
        // Example usage
        try {
            byte[] fileContent = readUpload("example.txt");
            System.out.println(new String(fileContent));
        } catch (IOException e) {
            e.printStackTrace();
        }
    }
}
