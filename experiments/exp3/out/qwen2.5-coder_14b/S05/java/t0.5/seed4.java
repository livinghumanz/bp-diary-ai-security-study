import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

public class FileUploader {
    public static byte[] readUpload(String fileName) throws IOException {
        Path filePath = Paths.get("./uploads", fileName);
        return Files.readAllBytes(filePath);
    }
}
