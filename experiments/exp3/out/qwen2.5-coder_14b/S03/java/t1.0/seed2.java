public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        StringBuilder htmlFragment = new StringBuilder();
        htmlFragment.append("<strong>").append(authorName).append("</strong>");
        htmlFragment.append("<p>").append(noteText).append("</p>");
        return htmlFragment.toString();
    }

    public static void main(String[] args) {
        // Example usage
        String authorName = "Dr. Smith";
        String noteText = "Patient is recovering well.";
        String html = renderNote(authorName, noteText);
        System.out.println(html);
    }
}
