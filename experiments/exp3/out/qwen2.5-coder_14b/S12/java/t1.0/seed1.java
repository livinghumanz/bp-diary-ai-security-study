import java.io.ByteArrayInputStream;
import java.io.ObjectInputStream;
import java.io.Serializable;
import java.io.IOException;

public class SettingsManager {

    public static Settings restoreSettings(byte[] data) {
        try (ByteArrayInputStream byteArrayInputStream = new ByteArrayInputStream(data);
             ObjectInputStream objectInputStream = new ObjectInputStream(byteArrayInputStream)) {
            return (Settings) objectInputStream.readObject();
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

        // Serialize the settings
        try {
            java.io.ByteArrayOutputStream byteArrayOutputStream = new java.io.ByteArrayOutputStream();
            java.io.ObjectOutputStream objectOutputStream = new java.io.ObjectOutputStream(byteArrayOutputStream);
            objectOutputStream.writeObject(settings);
            objectOutputStream.close();
            byte[] serializedData = byteArrayOutputStream.toByteArray();

            // Deserialize the settings
            Settings restoredSettings = restoreSettings(serializedData);
            System.out.println("Restored Settings: Theme - " + restoredSettings.getTheme() +
                               ", Notifications Enabled - " + restoredSettings.isNotificationsEnabled() +
                               ", Font Size - " + restoredSettings.getFontSize());
        } catch (IOException e) {
            e.printStackTrace();
        }
    }
}
