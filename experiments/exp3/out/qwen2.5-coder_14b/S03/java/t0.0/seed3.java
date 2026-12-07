public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        return "<strong>" + escapeHtml(authorName) + "</strong><p>" + escapeHtml(noteText) + "</p>";
    }

    private static String escapeHtml(String input) {
        if (input == null) {
            return "";
        }
        return input.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                    .replace("\"", "&quot;")
                    .replace("'", "&#39;");
    }

    public static void main(String[] args) {
        // Example usage
        String authorName = "Dr. Smith";
        String noteText = "The patient is feeling better today.";
        System.out.println(renderNote(authorName, noteText));
    }
}
