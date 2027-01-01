package overcut.model.services.quizai;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.LongSupplier;

import static overcut.model.services.quizai.QuizBank.Card;

/** Practice only. No reads or writes to ranked games, awards or cooldowns. */
@Service
public class QuizAiService {
    static final long EXPIRY = Duration.ofMinutes(30).toNanos();
    private static final int CAPACITY = 8192;
    private static final int RECENT = 128;
    private static final Set<String> LANGUAGES = Set.of("es","en");
    private static final Set<String> TOPICS = Set.of("all","press","period","retrospective",
            "race","drivers","teams","technology","titles","stories");
    private final Map<Long, Player> players = new LinkedHashMap<>(128, 0.75f, true);
    private final QuizBank bank;
    private final QuizSelector selector;
    private final Random random;
    private final LongSupplier clock;

    public record Stats(int answered, int hits, int streak) {}
    public record Question(UUID ticket, String lang, String topic, Integer decade, String category, String text,
                           List<String> options, Stats stats) {}
    public record Answer(int selected, int correctIndex, String explanation, String comparison, int year, String source,
                         String published, String corroboration, String comparisonSource, String origin,
                         boolean live, boolean writtenLive, Stats stats) {}
    public static final class StaleTicket extends RuntimeException {}
    public static final class InvalidSelection extends RuntimeException {}

    private record Prepared(String lang, String topic, Integer decade,
                            CompletableFuture<QuizSelector.Pick> future) {
        QuizSelector.Pick take(String requestedLang, String requestedTopic, Integer requestedDecade) {
            boolean applies = lang.equals(requestedLang) && topic.equals(requestedTopic)
                    && Objects.equals(decade,requestedDecade);
            try {
                // A filter change invalidates this pick. Give an ongoing
                // inference a short chance to free the shared model.
                var result = future.get(applies ? 7 : 2, TimeUnit.SECONDS);
                return applies && result.live() ? result : null;
            } catch (ExecutionException | TimeoutException e) {
                return null;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
    }

    private static final class Player {
        long lastSeen;
        final Deque<Card> recent = new ArrayDeque<>();
        Stats stats = new Stats(0,0,0);
        Question pending;
        QuizSelector.Pick pick;
        Prepared prepared;
        int correct;
        Answer answer;
    }

    @Autowired
    QuizAiService(QuizBank bank, QuizSelector selector) {
        this(bank, selector, new SecureRandom(), System::nanoTime);
    }

    QuizAiService(QuizBank bank, QuizSelector selector, Random random, LongSupplier clock) {
        this.bank = bank;
        this.selector = selector;
        this.random = random;
        this.clock = clock;
    }

    // Only the LRU lookup uses the shared lock. Inference and answer processing
    // are serialized per player, so concurrent clicks cannot score twice.
    private synchronized Player session(Long userId, boolean create) {
        long now = clock.getAsLong();
        var iterator = players.values().iterator();
        while (iterator.hasNext()) {
            if (now - iterator.next().lastSeen < EXPIRY) break;
            iterator.remove();
        }
        Player p = players.get(userId);
        if (p == null) {
            if (!create) throw new StaleTicket();
            if (players.size() >= CAPACITY) players.remove(players.keySet().iterator().next());
            p = new Player();
            players.put(userId, p);
        }
        p.lastSeen = now;
        return p;
    }

    private boolean fresh(Card card, Player p, int strictness, boolean anyDecade) {
        int position = 0;
        for (Card previous : p.recent) {
            if (card == previous) return false;
            if (strictness >= 1 && position < 16 && previous.event().equals(card.event())) return false;
            if (strictness >= 2 && position < 4 && card.family() != null
                    && card.family().equals(previous.family())) return false;
            if (strictness >= 2 && position == 0 &&
                    (anyDecade ? previous.year()/10 == card.year()/10 : previous.year() == card.year())) return false;
            if (strictness >= 3 && position == 0 && previous.category().equals(card.category())) return false;
            position++;
        }
        return true;
    }

    private List<Card> candidates(Player p, String topic, String lang, Integer decade, int round) {
        // The press collection has a reserved turn, independent of how
        // many thousands of classification records are added to F1DB.
        String pool = topic.equals("all") ? (round % 3 == 1 ? "press" : "history") : topic;
        if (topic.equals("all") && round==0 && !bank.cards("generated-"+lang,decade).isEmpty()) {
            pool = "generated-"+lang;
        }
        List<Card> deck = bank.cards(pool,decade);
        if (deck.isEmpty()) return List.of();
        List<Card> shortlist = new ArrayList<>(4);
        for (int attempt=0; attempt<100 && shortlist.size()<4; attempt++) {
            Card card = deck.get(random.nextInt(deck.size()));
            int strictness = 3 - attempt / 25;
            if (!shortlist.contains(card) && fresh(card,p,strictness,decade==null)) shortlist.add(card);
        }
        if (shortlist.isEmpty()) {
            // Small decks, e.g. a future specialty pack. Exhaust before repeating.
            for (Card card : deck) if (fresh(card,p,0,decade==null)) {
                shortlist.add(card);
                break;
            }
        }
        if (shortlist.isEmpty()) {
            for (var it = p.recent.descendingIterator(); it.hasNext();) {
                Card oldest = it.next();
                if (deck.contains(oldest)) {
                    shortlist.add(oldest);
                    break;
                }
            }
            if (shortlist.isEmpty()) shortlist.add(deck.get(0));
        }
        return List.copyOf(shortlist);
    }

    private QuizSelector.Pick next(Player p, String lang, String topic, Integer decade) {
        var offer = p.prepared;
        p.prepared = null;
        if (offer != null) {
            var ready = offer.take(lang,topic,decade);
            if (ready != null) return ready;
        }
        var shortlist = candidates(p,topic,lang,decade,p.stats.answered());
        if (shortlist.isEmpty()) throw new InvalidSelection();
        return selector.pick(bank.revision(),lang,shortlist);
    }

    public Question question(Long userId, String lang, String topic) {
        return question(userId,lang,topic,null);
    }

    public Question question(Long userId, String lang, String topic, Integer decade) {
        if (userId == null || lang == null || topic == null || !LANGUAGES.contains(lang)
                || !TOPICS.contains(topic)
                || (decade != null && (decade<1950 || decade>2020 || decade%10!=0))) throw new InvalidSelection();
        Player p = session(userId, true);
        synchronized (p) {
            if (p.pending != null && p.answer == null) {
                if (p.pending.lang().equals(lang)) return p.pending;
                // Translate the same fact, invalidating the old option mapping.
                topic = p.pending.topic();
                decade = p.pending.decade();
            } else {
                p.pick = next(p,lang,topic,decade);
                p.recent.remove(p.pick.card());
                p.recent.addFirst(p.pick.card());
                if (p.recent.size() > RECENT) p.recent.removeLast();
                if (p.pick.live()) {
                    var future = selector.prepare(bank.revision(),lang,
                            candidates(p,topic,lang,decade,p.stats.answered()+1));
                    if (future != null) p.prepared = new Prepared(lang,topic,decade,future);
                }
            }
            QuizBank.Localized local = p.pick.card().local(lang);
            List<String> options = new ArrayList<>(4);
            options.add(local.options().get(0));
            for (int i : p.pick.negatives()) options.add(local.options().get(i));
            Collections.shuffle(options,random);
            p.correct = options.indexOf(local.options().get(0));
            p.pending = new Question(UUID.randomUUID(),lang,topic,decade,p.pick.card().category(),p.pick.question(lang),
                    List.copyOf(options),p.stats);
            p.answer = null;
            return p.pending;
        }
    }

    public Answer answer(Long userId, UUID ticket, Integer choice) {
        if (userId == null || ticket == null || choice == null || choice < 0 || choice > 3) {
            throw new InvalidSelection();
        }
        Player p = session(userId, false);
        synchronized (p) {
            if (p.pending == null || !p.pending.ticket().equals(ticket)) throw new StaleTicket();
            if (p.answer != null) {
                if (p.answer.selected() != choice) throw new StaleTicket();
                return p.answer;
            }
            boolean hit = choice == p.correct;
            p.stats = new Stats(p.stats.answered()+1,p.stats.hits()+(hit ? 1 : 0),hit ? p.stats.streak()+1 : 0);
            Card card = p.pick.card();
            QuizBank.Localized local = card.local(p.pending.lang());
            String origin = card.editorial() ? "press" : local.generated() ? "model" : "history";
            String selected = p.pending.options().get(choice);
            p.answer = new Answer(choice,p.correct,local.explanation(),local.contrast(selected),
                    card.year(),card.source(),
                    card.published(),card.corroboration(),card.contrastSource(local,selected),origin,p.pick.live(),
                    p.pick.writtenFor(p.pending.lang()),p.stats);
            return p.answer;
        }
    }
}
