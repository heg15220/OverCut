import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { config } from '../../../config/constants';
import AiQuiz from './AiQuiz';

jest.mock('../../../helpers/sourceImages', () => ({ sourceImages: () => 'photo.jpg' }));

const q = {
    lang: 'en', category: 'teams', ticket: 'ticket-1', topic: 'all', text: 'Which constructor won?',
    options: ['Brabham', 'Williams', 'McLaren', 'Ferrari'], stats: { answered: 0, hits: 0, streak: 0 }
};
const result = {
    selected: 1, correctIndex: 2, explanation: 'McLaren won the race.', year: 1988, origin: 'press',
    source: 'https://www.motorsport.com/f1/news/report/1/', corroboration: 'https://www.formula1.com/en/story/',
    published: '2021-08-03', stats: { answered: 1, hits: 0, streak: 0 }
};
const originalFetch = global.fetch;
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
const start = () => render(<MemoryRouter><AiQuiz /></MemoryRouter>);

beforeEach(() => {
    sessionStorage.setItem(config.SERVICE_TOKEN_NAME, 'test-service-token');
    global.fetch = jest.fn().mockResolvedValueOnce(response(q));
});

afterEach(() => {
    global.fetch = originalFetch;
    sessionStorage.clear();
});

it('distinguishes live writing from selecting a precomputed question', async () => {
    global.fetch.mockResolvedValueOnce(response({ ...result, origin: 'model', live: true, writtenLive: true }));
    start();
    await waitFor(() => expect(screen.getByText(q.text)).toHaveFocus());
    expect(screen.queryByText(/Written live/)).toBeNull();
    fireEvent.keyDown(window, { key: 'b' });
    expect(await screen.findByText(/Written live by Qwen3.5-4B/)).toBeVisible();
    expect(screen.queryByText(/Live selection/)).toBeNull();
});

it('requests a question, submits only one option and shows the evidence after the verdict', async () => {
    global.fetch.mockResolvedValueOnce(response(result)).mockResolvedValueOnce(response({
        ...q, ticket: 'ticket-2', topic: 'press', text: 'Which team hired him?', stats: result.stats
    }));
    start();
    await waitFor(() => expect(screen.getByText(q.text)).toHaveFocus());
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByText(/motorsport\.com/i)).not.toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/overcut/api/quiz/ai/question', expect.objectContaining({
        method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer test-service-token' })
    }));
    fireEvent.keyDown(window, { key: 'b' });
    fireEvent.keyDown(window, { key: 'D' });
    expect(await screen.findByText(result.explanation)).toBeVisible();
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({ ticket: q.ticket, option: 1 });
    expect(screen.getByRole('button', { name: /Williams/ })).toHaveAttribute('data-verdict', 'miss');
    expect(screen.getByRole('button', { name: /McLaren/ })).toHaveAttribute('data-verdict', 'hit');
    expect(screen.getByRole('link', { name: 'Motorsport.com' })).toHaveAttribute('href', result.source);
    expect(screen.getByRole('link', { name: 'Formula1.com' })).toHaveAttribute('href', result.corroboration);
    expect(screen.getByText('Retrospective · 1988')).toBeVisible();
    expect(screen.queryByText(/Live selection/)).toBeNull();
    expect(screen.getByText('The answer was “McLaren”')).toBeVisible();
    expect(screen.getByTitle('Publication date')).toHaveAttribute('dateTime', '2021-08-03');
    fireEvent.change(screen.getByLabelText('Next topic'), { target: { value: 'press' } });
    fireEvent.change(screen.getByLabelText('Era'), { target: { value: '1980' } });
    fireEvent.click(screen.getByText('Next question'));
    expect(await screen.findByText('Which team hired him?')).toBeVisible();
    expect(JSON.parse(global.fetch.mock.calls[2][1].body).topic).toBe('press');
    expect(JSON.parse(global.fetch.mock.calls[2][1].body).decade).toBe(1980);
    expect(screen.queryByText(result.explanation)).not.toBeInTheDocument();
});

it('reveals the separate reference for the wrong choice only after answering', async () => {
    const url = 'https://github.com/f1db/f1db/blob/v2026.23.0/src/data/seasons/1988/entrants.yml';
    global.fetch.mockResolvedValueOnce(response({ ...result, live: true, origin: 'history', source: url,
        comparison: 'Williams was entered with a Judd engine.', comparisonSource: url + '#williams',
        published: null, corroboration: null }));
    start();
    const option = await screen.findByText('Williams');
    expect(screen.queryByText('Your pick on F1DB')).toBeNull();
    fireEvent.click(option);
    expect(await screen.findByText('Williams was entered with a Judd engine.')).toBeVisible();
    expect(screen.getByText(/Live selection by Qwen3\.5-4B/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Your pick on F1DB' })).toHaveAttribute('href',url + '#williams');
});

it('keeps archive issue dates at monthly precision without inventing a day', async () => {
    global.fetch.mockResolvedValueOnce(response({ ...result, year: 1959, published: '1959-09' }));
    start();
    fireEvent.click(await screen.findByText('Williams'));
    const date = await screen.findByTitle('Magazine issue');
    expect(date).toHaveAttribute('dateTime', '1959-09');
    expect(date).toHaveTextContent(/^Sep 1959$/);
    expect(screen.getByText('Period report · 1959')).toBeVisible();
});

it('does not steal shortcuts in an active dialog, a text box or a composition event', async () => {
    global.fetch.mockResolvedValueOnce(response(result));
    start();
    await screen.findByText(q.text);
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal','true');
    document.body.appendChild(modal);
    fireEvent.keyDown(window,{key:'B'});
    modal.remove();
    const box = document.createElement('input');
    document.body.appendChild(box);
    fireEvent.keyDown(box,{key:'B'});
    box.remove();
    fireEvent.keyDown(window,{key:'Process'});
    fireEvent.keyDown(window,{key:'B',ctrlKey:true});
    expect(global.fetch).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window,{key:'b'});
    expect(await screen.findByText(result.explanation)).toBeVisible();
    expect(screen.getByRole('button',{name:/B\. Williams · Incorrect answer/})).toBeDisabled();
});

it('retries the same choice when the response is lost, without allowing a second choice', async () => {
    global.fetch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response({
        ...result, selected: 2, origin: 'model', source: 'https://github.com/f1db/f1db/blob/data',
        published: undefined, corroboration: undefined
    }));
    start();
    fireEvent.click(await screen.findByText('McLaren'));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('button', { name: /Williams/ })).toBeDisabled();
    fireEvent.click(screen.getByText('Retry'));
    expect(await screen.findByText('Correct!')).toBeVisible();
    expect(global.fetch.mock.calls[1][1].body).toEqual(global.fetch.mock.calls[2][1].body);
    expect(screen.getByText('CC BY 4.0')).toBeVisible();
});

it('offers a new question for expired tickets', async () => {
    global.fetch.mockResolvedValueOnce(response(null, 409)).mockResolvedValueOnce(response({
        ...q, ticket: 'fresh', text: 'Which driver won?'
    }));
    start();
    fireEvent.click(await screen.findByText('Williams'));
    fireEvent.click(await screen.findByText('Resume session'));
    expect(await screen.findByText('Which driver won?')).toBeVisible();
});

it('uses Spanish and recovers safely from Strict Mode remounts', async () => {
    const locale = jest.spyOn(navigator, 'language', 'get').mockReturnValue('es-ES');
    try {
        global.fetch.mockResolvedValueOnce(response(q));
        render(<React.StrictMode><MemoryRouter><AiQuiz /></MemoryRouter></React.StrictMode>);
        await waitFor(() => expect(screen.getByLabelText('Pregunta 01')).toBeVisible());
        expect(JSON.parse(global.fetch.mock.calls[1][1].body).lang).toBe('es');
        expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    } finally {
        locale.mockRestore();
    }
});
