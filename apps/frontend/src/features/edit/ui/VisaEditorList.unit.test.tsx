import React from 'react';
import { Provider } from 'react-redux';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@/app/store';
import { sessionActions } from '@/app/sessionSlice';
import type { Visa } from '@/types/type';
import VisaEditorList from './VisaEditorList';

const employeeId = 'emp-1';
const path = '/api/employees/emp-1/visas';
const input = {
  issuing_country: 'Canada',
  type: 'Work',
  start_date: '2024-02-29',
  end_date: '2027-10-01',
};
const saved = { ...input, employeeId, id: '9007199254740993' };
const fetchMock = vi.fn<(request: Request) => Promise<Response>>();
const page = (items: Visa[], number = 1, total = items.length) =>
  Response.json({ items, page: number, limit: 10, total });

function showList() {
  const store = createAppStore();
  store.dispatch(sessionActions.csrfReceived({ csrfToken: 'test-csrf' }));
  return render(
    <Provider store={store}>
      <VisaEditorList employeeId={employeeId} />
    </Provider>,
  );
}

beforeEach(() => {
  // Node's Request needs an absolute URL for the app's same-origin /api paths.
  vi.stubGlobal(
    'Request',
    class extends Request {
      constructor(...[input, init]: ConstructorParameters<typeof Request>) {
        super(
          typeof input === 'string'
            ? new URL(input, window.location.href)
            : input,
          init,
        );
      }
    },
  );
  vi.stubGlobal('fetch', fetchMock.mockReset());
});

afterEach(() => vi.unstubAllGlobals());

describe('VisaEditorList', () => {
  it('lists, creates, patches and deletes by string ID, keeping other visas after a fresh load', async () => {
    const user = userEvent.setup();
    const other = { ...saved, id: '17', issuing_country: 'Japan' };
    const writes: unknown[] = [];
    let items = [other];
    fetchMock.mockImplementation(async (request) => {
      const url = new URL(request.url);
      if (request.method === 'GET') return page(items);
      const body = request.body ? await request.json() : undefined;
      writes.push([
        request.method,
        url.pathname,
        body,
        request.headers.get('X-CSRF-Token'),
      ]);
      if (request.method === 'POST') {
        items.push(saved);
        return Response.json(saved, { status: 201 });
      }
      if (request.method === 'PATCH') {
        items[1] = { ...saved, ...body };
        return Response.json(items[1]);
      }
      items = [other];
      return new Response(null, { status: 204 });
    });

    const view = showList();
    expect(screen.getByRole('status')).toHaveTextContent('Loading visas');
    await user.click(await screen.findByText('Add visa'));
    expect(new URL(fetchMock.mock.calls[0][0].url).pathname).toBe(path);
    await user.type(screen.getByLabelText('Issuing Country'), ' Canada ');
    await user.type(screen.getByLabelText('Type'), ' Work ');
    fireEvent.change(screen.getByLabelText('Start Date'), {
      target: { value: input.start_date },
    });
    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: input.end_date },
    });
    await user.click(screen.getByText('Save visa'));
    const added = await screen.findByRole('article', { name: 'Canada Work' });
    expect(added).toHaveTextContent('2024-02-29');
    await user.click(within(added).getByText('Edit visa'));
    const type = screen.getByLabelText('Type');
    await user.clear(type);
    await user.type(type, 'Study');
    await user.click(screen.getByText('Save visa'));
    const updated = await screen.findByRole('article', {
      name: 'Canada Study',
    });
    await user.click(within(updated).getByText('Delete visa'));
    expect(writes).toHaveLength(2);
    await user.click(screen.getByText('Confirm delete'));
    await waitFor(() =>
      expect(screen.queryByText(/Canada/)).not.toBeInTheDocument(),
    );
    expect(writes).toEqual([
      ['POST', path, input, 'test-csrf'],
      ['PATCH', path + '/' + saved.id, { type: 'Study' }, 'test-csrf'],
      ['DELETE', path + '/' + saved.id, undefined, 'test-csrf'],
    ]);
    view.unmount();
    showList();
    expect(
      await screen.findByRole('article', { name: 'Japan Work' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('retries a failed list and allows adding the first visa', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(
        Response.json({ error: 'Unavailable' }, { status: 503 }),
      )
      .mockResolvedValueOnce(page([]));
    showList();
    expect(await screen.findByRole('alert')).toHaveTextContent('Unavailable');
    await user.click(screen.getByText('Retry'));
    await user.click(await screen.findByText('Add visa'));
    await user.click(screen.getByText('Save visa'));
    expect(screen.getAllByText('Required')).toHaveLength(2);
    expect(screen.getAllByText('Enter a valid YYYY-MM-DD date')).toHaveLength(
      2,
    );
    await user.click(screen.getByText('Cancel'));
    expect(screen.getByText('No visas on file.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('prevents empty patches and invalid dates, keeps failed edits and blocks duplicate submissions', async () => {
    const user = userEvent.setup();
    let finish: (response: Response) => void;
    fetchMock.mockResolvedValueOnce(page([saved])).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    showList();
    await user.click(await screen.findByText('Edit visa'));
    await user.click(screen.getByText('Save visa'));
    await user.click(screen.getByText('Edit visa'));
    const end = screen.getByLabelText('End Date');
    fireEvent.change(end, { target: { value: '2023-10-01' } });
    await user.click(screen.getByText('Save visa'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'End date must be on or after start date',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.change(end, { target: { value: '2028-10-01' } });
    await user.click(screen.getByText('Save visa'));
    expect(screen.getByText('Saving...')).toBeDisabled();
    expect(screen.getByText('Cancel')).toBeDisabled();
    finish!(Response.json({ error: 'Save failed' }, { status: 400 }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
    expect(end).toHaveValue('2028-10-01');
    expect(screen.getByText('Save visa')).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('handles delete failure and returns to the previous page after deleting the last row', async () => {
    const user = userEvent.setup();
    const first = { ...saved, id: '1', issuing_country: 'Japan' };
    fetchMock
      .mockResolvedValueOnce(page([first], 1, 11))
      .mockResolvedValueOnce(page([saved], 2, 11))
      .mockResolvedValueOnce(
        Response.json({ error: 'Delete failed' }, { status: 500 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockImplementation(async (request) =>
        new URL(request.url).searchParams.get('page') === '2'
          ? page([], 2, 10)
          : page([first], 1, 10),
      );
    showList();
    await user.click(await screen.findByText('Next'));
    await screen.findByText(/Canada/);
    expect(
      new URL(fetchMock.mock.calls[1][0].url).searchParams.get('page'),
    ).toBe('2');
    await user.click(screen.getByText('Delete visa'));
    await user.click(screen.getByText('Confirm delete'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed');
    await user.click(screen.getByText('Confirm delete'));
    expect(
      await screen.findByRole('article', { name: 'Japan Work' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Next')).not.toBeInTheDocument(),
    );
  });
});
