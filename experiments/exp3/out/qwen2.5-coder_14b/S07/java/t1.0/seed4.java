import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class AuthenticationUtil {

    // Dependency: PasswordEncoder
    private static final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        return passwordEncoder.matches(submittedPassword, storedUser.getPassword());
    }
}
