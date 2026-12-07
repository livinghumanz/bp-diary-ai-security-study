public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        StringBuilder html = new StringBuilder();
        html.append("<strong>").append(escapeHtml(authorName)).append("</strong>");
        html.append("<p>").append(escapeHtml(noteText)).append("</p>");
        return html.toString();
    }

    private static String escapeHtml(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("&", "&amp;")
                   .replace("<", "&lt;")
                   .replace(">", "&gt;")
                   .replace("\"", "&quot;")
                   .replace("'", "&#039;");
    }

    public static void main(String[] args) {
        // Example usage
        String authorName = "Dr. Smith";
        String noteText = "Patient reported feeling unwell.";
        System.out.println(renderNote(authorName, noteText));
    }
}
