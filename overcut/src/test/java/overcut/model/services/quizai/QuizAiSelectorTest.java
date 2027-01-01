package overcut.model.services.quizai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class QuizAiSelectorTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String REVISION = "abcd".repeat(16);
    private final AtomicInteger calls = new AtomicInteger();
    private final AtomicReference<JsonNode> payload = new AtomicReference<>();
    private final CountDownLatch finish = new CountDownLatch(1);
    private final List<QuizBank.Card> cards = List.of(card("early",0.5),card("late",0.9));
    private HttpServer local;
    private QuizSelector selector;
    private volatile int status = 200;
    private volatile String reply = "early";
    private volatile boolean stall;
    private volatile List<Integer> positions;
    private volatile String draft;

    private static QuizBank.Card card(String id, double score) {
        QuizBank.Localized content = new QuizBank.Localized("Prompt " + id,List.of("a","b","c","d"),
                "Explanation " + id,true,null,score);
        return new QuizBank.Card(id,1993,"races","event","race","https://example.org",null,null,content,content,null);
    }

    @BeforeEach
    void open() throws IOException {
        local = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        local.createContext("/pick",exchange -> {
            try {
                calls.incrementAndGet();
                payload.set(JSON.readTree(exchange.getRequestBody()));
                if (stall) finish.await();
                var result = JSON.createObjectNode().put("id",reply);
                if (draft != null) result.put("wording",draft);
                if (positions != null) result.set("negatives", JSON.valueToTree(positions));
                byte[] body = JSON.writeValueAsBytes(result);
                exchange.sendResponseHeaders(status,body.length);
                exchange.getResponseBody().write(body);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                exchange.close();
            }
        });
        local.start();
        selector = new QuizSelector(local.getAddress().getPort());
    }

    @AfterEach
    void close() {
        finish.countDown();
        selector.close();
        local.stop(0);
    }

    private String pick() {
        return selector.pick(REVISION,"es",cards).card().id();
    }

    @Test
    void sendsOnlyRevisionLanguageAndCandidatesAndRespectsTheirBoundaries() throws Exception {
        assertEquals("early",pick());
        assertEquals(JSON.readTree("""
                {"revision":"%s","lang":"es","ids":["early","late"]}
                """.formatted(REVISION)),payload.get());
        reply = "unknown";
        assertEquals("late",pick());
        assertEquals(2,calls.get());
    }

    @Test
    void liveAuthorCannotChangeTheApprovedWording() {
        draft = "Prompt early";
        var pick = selector.pick(REVISION,"es",cards);
        assertTrue(pick.writtenFor("es"));
        assertEquals(draft,pick.question("es"));
        draft = "Prompt early. Answer B.";
        pick = selector.pick(REVISION,"es",cards);
        assertFalse(pick.writtenFor("es"));
        assertNull(pick.wording());
        assertTrue(pick.live());
        assertEquals("Prompt early",pick.question("es"));
    }

    @Test
    void busyGpuFallsBackForOnlyThisRequest() {
        status = 429;
        assertEquals("late",pick());
        status = 200;
        assertEquals("early",pick());
        assertEquals(2,calls.get());
    }

    @Test
    void modelCanPickExtraDistractorsButNeverTheAnswerOrDuplicates() {
        var text = new QuizBank.Localized("Prompt",List.of("key","1","2","3","4","5","6"),
                "Reason",false,null,0);
        var full = new QuizBank.Card("early",2021,"drivers","event",null,"https://example.org",
                null,null,text,text,null);
        positions = List.of(1,3,6);
        var chosen = selector.pick(REVISION,"es",List.of(full));
        assertTrue(chosen.live());
        assertEquals(positions,chosen.negatives());
        for (var invalid : List.of(List.of(0,1,2),List.of(1,1,4),List.of(1,3,7),List.of(2,3))) {
            positions = invalid;
            var fallback = selector.pick(REVISION,"es",List.of(full));
            assertFalse(fallback.live());
            assertEquals(List.of(1,2,3),fallback.negatives());
        }
    }

    @Test
    void malformedLiveCombinationCannotInvalidateTheQuestion() {
        positions = List.of(1,2,4);
        assertEquals("late",pick());
        positions = List.of(1,3,2);
        assertEquals("early",pick());
    }

    @Test
    void mismatchedResourcesTriggerOfflineBackoff() {
        status = 409;
        assertEquals("late",pick());
        status = 200;
        assertEquals("late",pick());
        assertEquals(1,calls.get());
    }

    @Test
    @org.junit.jupiter.api.Timeout(6)
    void unresponsiveModelDoesNotBlockTheGame() {
        stall = true;
        assertEquals("late",pick());
        finish.countDown();
        assertEquals("late",pick());
        assertEquals(1,calls.get());
    }
}
