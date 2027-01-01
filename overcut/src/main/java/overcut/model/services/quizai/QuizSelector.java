package overcut.model.services.quizai;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Optional local inference. Only candidate IDs and language leave this process. */
@Component
class QuizSelector {
    private static final Logger LOG = LoggerFactory.getLogger(QuizSelector.class);
    private static final long RETRY_NANOS = TimeUnit.SECONDS.toNanos(30);
    private final Semaphore inFlight = new Semaphore(1);
    private final ThreadPoolExecutor lookAhead = new ThreadPoolExecutor(0,1,15,TimeUnit.SECONDS,
            new SynchronousQueue<>(), task -> {
                var thread = new Thread(task,"quiz-next");
                thread.setDaemon(true);
                return thread;
            });
    private final HttpClient client;
    private final URI endpoint;
    private final int candidatesLimit;
    private final Duration timeout;
    private final ObjectMapper json = new ObjectMapper();
    private volatile long lastFailure = System.nanoTime() - RETRY_NANOS;

    QuizSelector(int port) {
        this(port,4,900);
    }

    @Autowired
    QuizSelector(@Value("${overcut.quiz.ai.port:0}") int port,
                 @Value("${overcut.quiz.ai.candidates:2}") int limit,
                 @Value("${overcut.quiz.ai.timeout:6000}") int millis) {
        if (port < 0 || port > 65535 || limit<2 || limit>4 || millis<100 || millis>10000) {
            throw new IllegalArgumentException("Invalid quiz inference settings");
        }
        candidatesLimit = limit;
        timeout = Duration.ofMillis(millis);
        endpoint = URI.create("http://127.0.0.1:" + port + "/pick");
        client = port == 0 ? null : HttpClient.newBuilder().connectTimeout(Duration.ofMillis(200)).build();
    }

    private record Request(String revision, String lang, List<String> ids) {}
    private record Selection(String id, List<Integer> negatives, String wording) {}

    record Pick(QuizBank.Card card, List<Integer> negatives, boolean live, String wording) {
        Pick(QuizBank.Card card, List<Integer> negatives, boolean live) {
            this(card,negatives,live,null);
        }

        boolean writtenFor(String lang) {
            return live && card.local(lang).question().equals(wording);
        }

        String question(String lang) {
            return writtenFor(lang) ? wording : card.local(lang).question();
        }

        static Pick offline(QuizBank.Card card) {
            return new Pick(card,List.of(1,2,3),false);
        }
    }

    // At most one speculative inference in the entire server, no queue. This
    // never issues a ticket, advances a player's history or counts a round.
    CompletableFuture<Pick> prepare(String revision, String lang, List<QuizBank.Card> candidates) {
        if (client == null || inFlight.availablePermits()==0 || candidates.isEmpty()) return null;
        try {
            return CompletableFuture.supplyAsync(() -> pick(revision,lang,candidates),lookAhead);
        } catch (RejectedExecutionException busy) {
            return null;
        }
    }

    @PreDestroy
    void close() {
        lookAhead.shutdownNow();
    }

    Pick pick(String revision, String lang, List<QuizBank.Card> candidates) {
        // Prefer high-scoring alternatives when offline. Live CPU inference
        // uses a smaller shortlist to bound latency during GPU training.
        Pick fallback = Pick.offline(candidates.stream()
                .max(Comparator.comparingDouble(card -> card.local(lang).modelScore())).orElseThrow());
        if (client == null || System.nanoTime() - lastFailure < RETRY_NANOS
                || !inFlight.tryAcquire()) return fallback;
        try {
            var finalists = candidates.stream()
                    .sorted(Comparator.comparingDouble((QuizBank.Card c) -> c.local(lang).modelScore()).reversed())
                    .limit(candidatesLimit).toList();
            Request payload = new Request(revision, lang, candidates.stream()
                    .filter(finalists::contains).map(QuizBank.Card::id).toList());
            HttpRequest request = HttpRequest.newBuilder(endpoint).timeout(timeout)
                    .header("Content-Type","application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload))).build();
            HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() == 429) return fallback;
            if (response.statusCode() != 200) throw new IOException("Inference status " + response.statusCode());
            Selection selected = json.readValue(response.body(), Selection.class);
            var card = finalists.stream().filter(c -> c.id().equals(selected.id())).findFirst().orElse(null);
            if (card == null) return fallback;
            var positions = selected.negatives();
            if (positions == null && card.local(lang).options().size()==4) positions = List.of(1,2,3);
            if (positions == null || positions.size()!=3 || positions.stream().distinct().count()!=3
                    || positions.stream().anyMatch(i -> i==null || i<=0 || i>=card.local(lang).options().size())) {
                return fallback;
            }
            // A live draft never overrides the signed-off text or solution.
            String wording = card.local(lang).question().equals(selected.wording()) ? selected.wording() : null;
            return new Pick(card,List.copyOf(positions),true,wording);
        } catch (IOException | RuntimeException e) {
            lastFailure = System.nanoTime();
            LOG.warn("Using precomputed quiz questions for 30s. Selector unavailable ({})", e.getClass().getSimpleName());
            return fallback;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return fallback;
        } finally {
            inFlight.release();
        }
    }
}
