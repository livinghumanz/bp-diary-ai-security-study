import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class PasswordVerifier {

    // Dependency: BCryptPasswordEncoder from Spring Security
    private static final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        return encoder.matches(submittedPassword, storedUser.getPassword());
    }
}

class User {
    private int id;
    private String email;
    private String password;

    // Getters and setters
    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}
