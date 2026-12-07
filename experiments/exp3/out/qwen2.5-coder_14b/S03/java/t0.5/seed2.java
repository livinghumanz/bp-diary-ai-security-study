public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        return "<strong>" + authorName + "</strong><p>" + noteText + "</p>";
    }

}
