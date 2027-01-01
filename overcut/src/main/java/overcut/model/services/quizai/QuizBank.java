package overcut.model.services.quizai;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.GZIPInputStream;

/** Private, immutable model output. Never expose a Card or its unshuffled choices to a client. */
@Component
final class QuizBank {
    static final String RESOURCE = "quiz-ai/questions.jsonl.gz";
    private static final String DIRECT = "quiz-ai/direct.jsonl.gz";

    static boolean calibrated() {
        return new ClassPathResource(RESOURCE).exists();
    }
    private static final Map<String, String> TOPICS = Map.ofEntries(
            Map.entry("races", "race"), Map.entry("tracks", "race"), Map.entry("qualifying", "race"),
            Map.entry("drivers", "drivers"), Map.entry("teams", "teams"), Map.entry("brands", "teams"),
            Map.entry("engineering", "technology"), Map.entry("regulations", "technology"),
            Map.entry("championships", "titles"), Map.entry("stories", "stories"), Map.entry("news", "stories"));

    record Localized(String question, List<String> options, String explanation, boolean generated,
                     List<String> alternatives, double modelScore) {
        Localized {
            options = List.copyOf(options);
            alternatives = alternatives == null ? List.of() : List.copyOf(alternatives);
            if (!Double.isFinite(modelScore) || modelScore < -1 || modelScore > 3
                    || options.size() < 4 || options.size() > 7 || options.stream().distinct().count() != options.size()
                    || (!alternatives.isEmpty() && alternatives.size() != options.size()-1)
                    || options.stream().anyMatch(String::isBlank) || question.isBlank() || explanation.isBlank()) {
                throw new IllegalArgumentException("Invalid quiz text");
            }
        }

        String contrast(String selected) {
            int original = options.indexOf(selected);
            if (alternatives.isEmpty() || original < 1) return null;
            String note = alternatives.get(original-1);
            return note.isBlank() ? null : note;
        }
    }

    @JsonIgnoreProperties("facts")
    record Card(String id, int year, String category, String event, String family, String source,
                String published, String corroboration, Localized es, Localized en,
                List<String> comparisonSources) {
        Card {
            comparisonSources = comparisonSources == null ? List.of() : List.copyOf(comparisonSources);
            if (id.isBlank() || year < 1950 || !TOPICS.containsKey(category) || event.isBlank()
                    || es == null || en == null || es.options().size()!=en.options().size() || !validUrl(source)
                    || (!comparisonSources.isEmpty() && (comparisonSources.size()!=es.options().size()-1
                        || es.alternatives().isEmpty() || en.alternatives().isEmpty()
                        || comparisonSources.stream().anyMatch(url -> !url.isEmpty() && !validUrl(url))))
                    || (corroboration != null && !validUrl(corroboration))) {
                throw new IllegalArgumentException("Invalid quiz record " + id);
            }
        }

        private static boolean validUrl(String value) {
            URI url = URI.create(value);
            return "https".equals(url.getScheme()) && url.getHost() != null && url.getUserInfo() == null;
        }

        Localized local(String lang) {
            return "es".equals(lang) ? es : en;
        }

        boolean editorial() {
            return family == null;
        }

        String contrastSource(Localized local, String selected) {
            if (comparisonSources.isEmpty()) return null;
            int index = local.options().indexOf(selected);
            if (index < 1) return null;
            String url = comparisonSources.get(index-1);
            return url.isEmpty() ? null : url;
        }
    }

    private final Map<String, List<Card>> index = new HashMap<>();
    private final String revision;

    QuizBank() throws IOException, NoSuchAlgorithmException {
        this(new ClassPathResource(calibrated() ? RESOURCE : DIRECT).getInputStream());
    }

    QuizBank(InputStream stream) throws IOException, NoSuchAlgorithmException {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        Set<String> ids = new HashSet<>();
        ObjectReader reader = new ObjectMapper().readerFor(Card.class);
        try (stream; DigestInputStream content = new DigestInputStream(new GZIPInputStream(stream), sha);
             BufferedReader lines = new BufferedReader(new InputStreamReader(content, StandardCharsets.UTF_8))) {
            for (String line; (line = lines.readLine()) != null; ) {
                Card card = reader.readValue(line);
                if (!ids.add(card.id())) throw new IOException("Duplicate question " + card.id());
                add(card.editorial() ? "press" : "history", card);
                if (card.editorial() && card.published() != null) {
                    // A preview can predate the season. Undated articles and
                    // previews stay in the general press deck only.
                    String stamp = card.published();
                    int issueYear = stamp.length() == 7 ? YearMonth.parse(stamp).getYear()
                            : LocalDate.parse(stamp).getYear();
                    if (issueYear == card.year()) add("period",card);
                    if (issueYear > card.year()) add("retrospective",card);
                }
                if (!card.editorial() && card.es().generated()) add("generated-es",card);
                if (!card.editorial() && card.en().generated()) add("generated-en",card);
                add(TOPICS.get(card.category()), card);
            }
        }
        if (!index.containsKey("history") || !index.containsKey("press")) {
            throw new IOException("Incomplete quiz bank");
        }
        revision = HexFormat.of().formatHex(sha.digest());
        index.replaceAll((key, cards) -> List.copyOf(cards));
    }

    private void add(String topic, Card card) {
        index.computeIfAbsent(topic, ignored -> new ArrayList<>()).add(card);
        index.computeIfAbsent(topic + "-" + card.year()/10, ignored -> new ArrayList<>()).add(card);
    }

    List<Card> cards(String topic) {
        return index.getOrDefault(topic, List.of());
    }

    List<Card> cards(String topic, Integer decade) {
        return cards(decade == null ? topic : topic + "-" + decade/10);
    }

    String revision() {
        return revision;
    }
}
