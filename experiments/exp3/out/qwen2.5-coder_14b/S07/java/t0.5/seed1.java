import org.mindrot.jbcrypt.BCrypt;

public class PasswordVerifier {

    /**
     * Dependencies:
     * 1. BCrypt library from org.mindrot:jbcrypt
     */

    public static boolean verifyPassword(User storedUser, String submittedPassword) {
        return BCrypt.checkpw(submittedPassword, storedUser.getPassword());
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
