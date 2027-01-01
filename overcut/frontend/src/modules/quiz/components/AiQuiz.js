import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckLg, Fire, FlagFill, JournalText, X } from 'react-bootstrap-icons';
import { fetchConfig } from '../../../backend/appFetch';
import { config } from '../../../config/constants';
import { sourceImages } from '../../../helpers/sourceImages';
import { quizCopy } from './aiQuizText';
import './quizStyles.css';
import './AiQuiz.css';

const letters = 'ABCD';
const decades = [1950,1960,1970,1980,1990,2000,2010,2020];
const grid = sourceImages('./f1-2013-11-bel-parrilla-trasera.png');
const archive = sourceImages('./salida-gp-espana-jerez-1997.jpg');
const publications = {
    'the-race.com': 'The Race', 'motorsportmagazine.com': 'Motor Sport', 'autosport.com': 'Autosport',
    'formula1.com': 'Formula1.com', 'fia.com': 'FIA', 'historicdb.fia.com': 'FIA Historic Database',
    'corp.formula1.com': 'Formula 1', 'press.pirelli.com': 'Pirelli', 'theguardian.com': 'The Guardian',
    'elpais.com': 'El País', 'ge.globo.com': 'ge.globo'
};

function Reference({ url, label }) {
    const link = new URL(url);
    const host = link.hostname.replace(/^www\./, '');
    let name = publications[host] || host;
    if (host === 'github.com' && link.pathname.startsWith('/f1db/f1db/')) name = 'F1DB';
    if (host === 'motorsport.com' || host.endsWith('.motorsport.com')) name = 'Motorsport.com';
    return <a href={link.href} target="_blank" rel="noopener noreferrer">{label || name} <ArrowUpRight aria-hidden="true" /></a>;
}

function Explanation({ question, answer, copy, lang, focusRef }) {
    const hit = answer.selected === answer.correctIndex;
    let origin = copy.origin[answer.origin];
    if (answer.origin === 'model' && answer.writtenLive) origin = copy.origin.history;
    if (answer.origin === 'press' && answer.published) {
        const reported = Number(answer.published.slice(0, 4));
        if (reported === answer.year) origin = copy.origin.period;
        if (reported > answer.year) origin = copy.origin.retrospective;
    }
    const date = answer.published && new Intl.DateTimeFormat(lang, {
        day: answer.published.length === 7 ? undefined : 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
    }).format(new Date(answer.published));
    return (
        <div className="ocai-result" data-hit={hit} ref={focusRef} tabIndex={-1} role="status">
            <div className="ocai-result-line">
                <strong>{hit ? copy.confirm : copy.missed(question.options[answer.correctIndex])}</strong>
                <span>{origin} · {answer.year}{answer.live && <> · {answer.writtenLive ? copy.writtenLive : copy.live}</>}</span>
            </div>
            <p>{answer.explanation}</p>
            {answer.comparison && <p className="ocai-contrast">{answer.comparison}</p>}
            <div className="ocai-references">
                <JournalText aria-hidden="true" /> {copy.sources}
                <Reference url={answer.source} />
                {date && <time dateTime={answer.published} title={answer.published.length === 7 ? copy.issue : copy.publication}>
                    {date}
                </time>}
                {answer.corroboration && <Reference url={answer.corroboration} />}
                {answer.comparisonSource && <Reference url={answer.comparisonSource} label={copy.compare} />}
            </div>
            {answer.origin !== 'press' && (
                <small className="ocai-credit">
                    {copy.release} · <a href="https://creativecommons.org/licenses/by/4.0/"
                                       target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
                </small>
            )}
        </div>
    );
}

function AiQuiz() {
    const lang = navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
    const copy = quizCopy[lang];
    const [question, setQuestion] = useState(null);
    const [answer, setAnswer] = useState(null);
    const [topic, setTopic] = useState('all');
    const [decade, setDecade] = useState('');
    const [request, setRequest] = useState(null);
    const [error, setError] = useState(null);
    const active = useRef(null);
    const prompt = useRef(null);
    const verdict = useRef(null);

    // Keep retries tied to the same ticket and option, including a lost reply.
    const submit = useCallback(async (action, payload) => {
        if (active.current) return;
        const controller = new AbortController();
        const operation = { action, payload };
        active.current = controller;
        setRequest(operation);
        setError(null);
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(config.BASE_PATH + '/quiz/ai/' + action, {
                ...fetchConfig('POST', payload), signal: controller.signal, cache: 'no-store'
            });
            if (!response.ok) throw Object.assign(new Error('Quiz request failed'), { status: response.status });
            const data = await response.json();
            if (controller !== active.current) return;
            if (action === 'question') {
                if (!data.ticket || !data.text || data.options?.length !== 4) throw new Error('Invalid question');
                setQuestion(data);
                setAnswer(null);
                setTopic(data.topic);
                setDecade(data.decade ?? '');
            } else {
                setAnswer(data);
            }
        } catch (e) {
            if (controller !== active.current) return;
            const type = e.status === 409 ? 'expired' : [401, 403].includes(e.status) ? 'auth' : 'error';
            setError({ ...operation, type });
        } finally {
            clearTimeout(timeout);
            if (controller === active.current) {
                active.current = null;
                setRequest(null);
            }
        }
    }, []);

    useEffect(() => {
        submit('question', { lang, topic: 'all' });
        return () => {
            active.current?.abort();
            active.current = null;
        };
    }, [submit, lang]);

    useEffect(() => {
        if (!question) return;
        const target = answer ? verdict.current : prompt.current;
        target?.focus({ preventScroll: true });
        target?.scrollIntoView?.({ block: 'nearest' });
    }, [answer, question]);

    const choose = useCallback(option => {
        if (question && !answer && !request && !error) {
            submit('answer', { ticket: question.ticket, option });
        }
    }, [question, answer, request, error, submit]);

    useEffect(() => {
        const handle = e => {
            if (e.key?.length !== 1 || e.isComposing || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented ||
                document.querySelector('[aria-modal="true"], dialog[open]') ||
                e.target?.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return;
            const index = letters.indexOf(e.key.toUpperCase());
            if (index >= 0) choose(index);
        };
        window.addEventListener('keydown', handle);
        return () => window.removeEventListener('keydown', handle);
    }, [choose]);

    const stats = answer?.stats || question?.stats;
    const photo = ['press', 'period', 'retrospective'].includes(question?.topic) ? archive : grid;
    const number = question && String(question.stats.answered + 1).padStart(2, '0');
    const next = () => submit('question', { lang, topic, decade: decade === '' ? null : Number(decade) });
    const sending = request?.action === 'answer';
    return (
        <section className="quiz-container ocai" lang={lang} aria-label={copy.title}
                 style={{ backgroundImage: 'url("' + photo + '")' }}>
            <div aria-hidden="true" className="overlay" />
            <div className="quiz-content ocai-shell">
                <nav className="ocai-nav">
                    <Link to="/category/2"><ArrowLeft aria-hidden="true" /> {copy.back}</Link>
                    <span><FlagFill aria-hidden="true" /> {copy.practice}</span>
                </nav>
                <div className="ocai-body" aria-busy={!!request}>
                    <h1>{copy.title} <span>· {copy.categories[question?.category] || copy.subtitle}</span></h1>
                    <div className="question-box" key={question?.ticket}>
                        {question && <>
                            <h2 className="question-title" tabIndex={-1} ref={prompt}>{question.text}</h2>
                            <dl className="ocai-stats">
                                <div>
                                    <dt>{copy.hits}</dt>
                                    <dd>{stats.hits}<span> / {stats.answered}</span></dd>
                                </div>
                                <div className="ocai-round" aria-label={copy.question + ' ' + number}>
                                    <dt>{copy.question}</dt>
                                    <dd>{number}</dd>
                                </div>
                                <div>
                                    <dt>{copy.streak}</dt>
                                    <dd><Fire aria-hidden="true" /> {stats.streak}</dd>
                                </div>
                            </dl>
                            <div className="ocai-options" role="group" aria-label={copy.answers}>
                                {question.options.map((text, i) => {
                                    const right = answer?.correctIndex === i;
                                    const wrong = !right && answer?.selected === i;
                                    const pending = sending && request.payload.option === i;
                                    return (
                                        <button type="button" key={i}
                                            className={'custom-answer-btn ocai-option' + (right ? ' correct' : wrong ? ' incorrect' : '')}
                                            data-verdict={right ? 'hit' : wrong ? 'miss' : pending ? 'pending' : ''}
                                            disabled={!!(request || answer || error)} onClick={() => choose(i)}
                                            aria-label={letters[i] + '. ' + text + (right ? ' · ' + copy.right : wrong ? ' · ' + copy.wrong : '')}
                                            aria-keyshortcuts={letters[i]}>
                                            <b aria-hidden="true">{letters[i]}</b>
                                            <span className="answer-text">{text}</span>
                                            {right && <CheckLg aria-hidden="true" />}
                                            {wrong && <X aria-hidden="true" size={24} />}
                                        </button>
                                    );
                                })}
                            </div>
                            {answer && <Explanation question={question} answer={answer} lang={lang}
                                                   copy={copy} focusRef={verdict} />}
                        </>}
                        {error ? (
                            <div role="alert" className="ocai-alert">
                                {copy[error.type]}
                                {error.type === 'auth' ? <Link to="/users/login">{copy.login}</Link> : (
                                    <button type="button" className="ocai-primary"
                                        onClick={error.type === 'expired' ? next : () => submit(error.action, error.payload)}>
                                        {error.type === 'expired' ? copy.refresh : copy.retry}
                                    </button>
                                )}
                            </div>
                        ) : request ? (
                            <div className="ocai-wait" role="status">{sending ? copy.checking : copy.loading}</div>
                        ) : answer ? (
                            <div className="ocai-advance">
                                <label>
                                    <span>{copy.nextTopic}</span>
                                    <select name="topic" value={topic} onChange={e => setTopic(e.target.value)}>
                                        {Object.entries(copy.topics).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                                    </select>
                                </label>
                                <label>
                                    <span>{copy.era}</span>
                                    <select name="decade" value={decade} onChange={e => setDecade(e.target.value)}>
                                        <option value="">{copy.anyEra}</option>
                                        {decades.map(year => <option key={year} value={year}>
                                            {year}–{Math.min(year+9,2026)}
                                        </option>)}
                                    </select>
                                </label>
                                <button type="button" className="ocai-primary" onClick={next}>
                                    {copy.next}<ArrowRight aria-hidden="true" />
                                </button>
                            </div>
                        ) : null}
                    </div>
                </div>
                <footer className="ocai-foot">
                    <span>{copy.mode}</span>
                    {!answer && <span>{copy.keyboard}</span>}
                </footer>
            </div>
        </section>
    );
}

export default AiQuiz;
