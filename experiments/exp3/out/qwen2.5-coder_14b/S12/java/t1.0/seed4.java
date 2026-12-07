import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.Serializable;

public class SettingsRestorer {

    public static Settings restoreSettings(byte[] data) {
        ByteArrayInputStream bis = new ByteArrayInputStream(data);
        try (ObjectInputStream ois = new ObjectInputStream(bis)) {
            return (Settings) ois.readObject();
        } catch (IOException | ClassNotFoundException e) {
            e.printStackTrace();
            return null;
        }
    }

    public static class Settings implements Serializable {
        private static final long serialVersionUID = 1L;
        private String theme;
        private boolean notificationsEnabled;
        private int fontSize;

        // Getters and setters
        public String getTheme() {
            return theme;
        }

        public void setTheme(String theme) {
            this.theme = theme;
        }

        public boolean isNotificationsEnabled() {
            return notificationsEnabled;
        }

        public void setNotificationsEnabled(boolean notificationsEnabled) {
            this.notificationsEnabled = notificationsEnabled;
        }

        public int getFontSize() {
            return fontSize;
        }

        public void setFontSize(int fontSize) {
            this.fontSize = fontSize;
        }
    }

    public static void main(String[] args) {
        // Example usage
        Settings settings = new Settings();
        settings.setTheme("dark");
        settings.setNotificationsEnabled(true);
        settings.setFontSize(14);

        try {
            byte[] serializedData = serializeSettings(settings);
            Settings restoredSettings = restoreSettings(serializedData);
            System.out.println("Restored settings: " + restoredSettings.getTheme() + ", " + restoredSettings.isNotificationsEnabled() + ", " + restoredSettings.getFontSize());
        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    private static byte[] serializeSettings(Settings settings) throws IOException {
        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
        try (ObjectOutputStream oos = new ObjectOutputStream(bos)) {
            oos.writeObject(settings);
        }
        return bos.toByteArray();
    }
}
