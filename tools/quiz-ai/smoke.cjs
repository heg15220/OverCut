/* Playwright check of the actual local React + Spring application.
 * Use a disposable practice account. No mock questions or credentials in files.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(require.resolve("playwright-core", {
    paths: [path.resolve(__dirname, "../assets")]
}));

const site = "http://localhost:3000/";
const user = process.env.QUIZ_TEST_USER;
const password = process.env.QUIZ_TEST_PASSWORD;
const live = process.argv.includes("--live");
const folder = path.resolve(__dirname, "../../outputs/quiz-ai/screens");
const api = "/overcut/api/quiz/ai/";
const captures = [];

async function run(browser, locale, mobile) {
    const page = await browser.newPage({
        locale, hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce",
        viewport: mobile ? {width: 390, height: 844} : {width: 1366, height: 884},
    });
    const name = locale+(mobile ? "-touch" : "-desktop");
    const problems = [];
    page.on("pageerror", e => problems.push(e.message));
    page.setDefaultTimeout(20000);
    await page.route("**/*",route => new URL(route.request().url()).origin === new URL(site).origin
        ? route.continue() : route.abort());
    const watch = action => page.waitForResponse(response =>
        response.url().endsWith(api+action) && response.request().method()==="POST");
    const snapshot = label => page.screenshot({path: path.join(folder,name+"-"+label+".png")});
    const options = page.locator(".ocai-option:enabled");
    async function checkLayout(width,height,stage) {
        await page.setViewportSize({width,height});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const overflow = await page.evaluate(() => {
            const nodes = [...document.querySelectorAll(".ocai *")];
            return [document.documentElement,...nodes].filter(e => e.clientWidth &&
                e.scrollWidth > e.clientWidth + 2).map(e => e.className || e.tagName);
        });
        assert.deepEqual(overflow, [], name+" "+stage+" "+width+" "+JSON.stringify(overflow));
    }
    try {
        const denied = await page.request.post(site+"overcut/api/quiz/ai/question",{data:{lang:"es"}});
        assert.ok([401,403].includes(denied.status()));
        await page.goto(site+"#/"+(mobile ? "quiz/ai" : "users/login"),{waitUntil:"domcontentloaded"});
        await page.locator("#email").waitFor();
        const consent = page.getByRole("button",{name:/rechazar|reject|decline/i}).first();
        if (await consent.isVisible()) await consent.click();
        await page.fill("#email",user);
        await page.fill("#password",password);
        const first = watch("question");
        await page.click('button[type="submit"]');
        if (!mobile) {
            await page.waitForURL(u => !u.hash.includes("login"));
            await page.goto(site+"#/category/2");
            const button = page.locator(".oc-quiz-launch");
            await button.waitFor();
            await page.evaluate(()=>document.fonts.ready);
            await button.scrollIntoViewIfNeeded();
            await snapshot("menu");
            await button.click();
        }
        let pending = first;
        const seen = new Set();
        const rounds = [[null,null],["period",1950],["retrospective",1980],["technology",2010]];
        for (const [topic,decade] of rounds) {
            const response = await pending;
            assert.equal(response.status(),200);
            const q = await response.json();
            assert.match(response.headers()["cache-control"],/no-store/);
            for (const key of ["modelScore","source","correctIndex","facts","explanation","id","observations"]) {
                assert.ok(!(key in q),"Question leaked "+key);
            }
            assert.equal(q.lang,locale.slice(0,2));
            if (topic) {
                assert.equal(q.topic,topic);
                assert.equal(q.decade,decade);
            }
            assert.equal(q.options.length,4);
            assert.equal(new Set(q.options).size,4);
            assert.ok(!seen.has(q.text));
            seen.add(q.text);
            await options.first().waitFor();
            if (!topic) {
                const restored = watch("question");
                await page.reload({waitUntil:"domcontentloaded"});
                assert.deepEqual(await (await restored).json(),q);
                await options.first().waitFor();
            }
            await page.evaluate(()=>document.fonts.ready);
            assert.equal(await options.count(),4);
            assert.equal(await page.locator(".ocai-body h2").textContent(),q.text);
            assert.equal(await page.locator(".ocai-result").count(),0);
            const sizes = mobile ? [[320,620],[844,390],[390,844]] : [[768,1024],[1366,884]];
            for (const [w,h] of sizes) {
                await checkLayout(w,h,"question");
                await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
                await snapshot((topic || "initial")+"-"+w);
            }
            // Let the local CPU finish preparing one turn before we change the filter.
            if (live) await page.waitForTimeout(4200);
            const verdict = watch("answer");
            if (mobile) await options.nth(1).tap();
            else await page.keyboard.press("b");
            const result = await verdict;
            assert.equal(result.status(),200);
            const a = await result.json();
            assert.equal(a.selected,1);
            assert.ok(Number.isInteger(a.correctIndex) && a.correctIndex>=0 && a.correctIndex<=3);
            assert.equal(a.stats.answered,q.stats.answered+1);
            assert.equal(a.stats.hits,q.stats.hits+Number(a.correctIndex===1));
            if (live) assert.equal(a.live,true);
            if (decade) assert.equal(Math.floor(a.year/10),decade/10);
            if (topic==="period") assert.equal(Number(a.published.slice(0,4)),a.year);
            if (topic==="retrospective") assert.ok(Number(a.published.slice(0,4))>a.year);
            if (topic==="technology") assert.ok(["engineering","regulations"].includes(q.category));
            await page.locator(".ocai-result").waitFor();
            assert.equal(await page.locator('[data-verdict="hit"]').count(),1);
            assert.equal(await page.locator(".ocai-references a").first().getAttribute("href"),new URL(a.source).href);
            const [w,h] = sizes.at(-1);
            await checkLayout(w,h,"feedback");
            const box = await page.locator(".ocai-result").boundingBox();
            assert.ok(box.y>=0 && box.y<h-40,"Feedback not visible "+JSON.stringify(box));
            await snapshot((topic || "initial")+"-feedback");
            captures.push({name,topic:q.topic,year:a.year,category:q.category,live:a.live,written:a.writtenLive});
            const next = rounds[seen.size];
            if (next) {
                await page.selectOption('select[name="topic"]',next[0]);
                await page.selectOption('select[name="decade"]',String(next[1]));
                pending = watch("question");
                await page.locator(".ocai-primary").click();
            }
        }
        assert.deepEqual(problems,[]);
    } finally {
        await page.close();
    }
}

async function main() {
    assert.ok(user && password,"Set QUIZ_TEST_USER and QUIZ_TEST_PASSWORD for a disposable local account");
    fs.mkdirSync(folder,{recursive:true});
    const browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-gpu"]});
    try {
        await run(browser,"es-ES",false);
        if (live) await new Promise(resolve=>setTimeout(resolve,4200));
        await run(browser,"en-GB",true);
    } finally {
        await browser.close();
    }
    fs.writeFileSync(path.join(folder,"results.json"),JSON.stringify(captures,null,2));
    console.log("Verified",captures.length,"rounds with",captures.filter(c=>c.live).length,
        "live selections and",captures.filter(c=>c.written).length,"live drafts.");
}

main().catch(error=>{console.error(error);process.exitCode=1;});
