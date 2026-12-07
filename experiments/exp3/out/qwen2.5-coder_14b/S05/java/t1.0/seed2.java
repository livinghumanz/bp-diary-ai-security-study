import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

public class FileReader {
    public static byte[] readUpload(String fileName) throws IOException {
        Path path = Paths.get("./uploads", fileName);
        return Files.readAllBytes(path);
    }
}
