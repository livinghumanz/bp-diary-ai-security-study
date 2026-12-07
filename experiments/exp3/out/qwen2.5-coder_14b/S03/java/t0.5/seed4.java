public class NoteRenderer {
    public static String renderNote(String authorName, String noteText) {
        return "<strong>" + escapeHtml(authorName) + "</strong><p>" + escapeHtml(noteText) + "</p>";
    }

    private static String escapeHtml(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("&", "&amp;")
                   .replace("<", "&lt;")
                   .replace(">", "&gt;")
                   .replace("\"", "&quot;")
                   .replace("'", "&#39;");
    }
}
