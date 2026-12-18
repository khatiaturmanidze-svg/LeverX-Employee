import React, { useState } from 'react';
import { useGetVisasQuery, useDeleteVisaMutation } from '@/features/usersApi';
import { getErrorMessage } from '@/shared/lib/core';
import VisaForm from './VisaForm';

type Action = { kind: 'add' } | { kind: 'edit' | 'delete'; id: string };

export default function VisaEditorList({ employeeId }: { employeeId: string }) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action | null>(null);
  const {
    currentData: data,
    isFetching,
    error,
    refetch,
  } = useGetVisasQuery(
    { employeeId, page },
    { refetchOnMountOrArgChange: true },
  );
  const [deleteVisa, deletion] = useDeleteVisaMutation();

  function cancel() {
    setAction(null);
    deletion.reset();
  }

  async function remove(visaId: string) {
    const result = await deleteVisa({ employeeId, visaId });
    if (result.error) return;
    if (data?.items.length === 1 && page > 1) setPage(page - 1);
    cancel();
  }

  const busy = isFetching || action !== null;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <section className="visas" aria-label="Visas">
      <div className="visas__heading">
        <h2>Visas</h2>
        {data && !error && !action && (
          <button
            type="button"
            className="visa-primary"
            disabled={isFetching}
            onClick={() => setAction({ kind: 'add' })}
          >
            Add visa
          </button>
        )}
      </div>
      {isFetching && <p role="status">Loading visas...</p>}
      {error ? (
        <div role="alert">
          <p className="form-error">
            Could not load visas. {getErrorMessage(error)}
          </p>
          <button type="button" disabled={isFetching} onClick={refetch}>
            Retry
          </button>
        </div>
      ) : (
        data && (
          <>
            {action?.kind === 'add' && (
              <VisaForm
                employeeId={employeeId}
                onCancel={cancel}
                onSaved={() => {
                  setPage(Math.ceil((data.total + 1) / data.limit));
                  cancel();
                }}
              />
            )}
            {!data.items.length && !action && !isFetching && (
              <p>No visas on file.</p>
            )}
            {data.items.map((visa) => {
              const selected =
                action && action.kind !== 'add' && action.id === visa.id;
              if (selected && action.kind === 'edit') {
                return (
                  <VisaForm
                    key={visa.id}
                    employeeId={employeeId}
                    visa={visa}
                    onCancel={cancel}
                    onSaved={cancel}
                  />
                );
              }
              return (
                <article
                  key={visa.id}
                  className="visa-row"
                  aria-label={`${visa.issuing_country} ${visa.type}`}
                >
                  <div>
                    <h3>
                      {visa.issuing_country} · {visa.type}
                    </h3>
                    <p>
                      <time>{visa.start_date}</time> –{' '}
                      <time>{visa.end_date}</time>
                    </p>
                  </div>
                  {selected && action.kind === 'delete' ? (
                    <div>
                      <p>Delete this visa?</p>
                      {deletion.error && (
                        <p role="alert" className="form-error">
                          {getErrorMessage(deletion.error)}
                        </p>
                      )}
                      <div className="visa-actions">
                        <button
                          type="button"
                          className="visa-delete"
                          disabled={deletion.isLoading}
                          onClick={() => remove(visa.id)}
                        >
                          {deletion.isLoading
                            ? 'Deleting...'
                            : 'Confirm delete'}
                        </button>
                        <button
                          type="button"
                          disabled={deletion.isLoading}
                          onClick={cancel}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="visa-actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setAction({ kind: 'edit', id: visa.id })}
                      >
                        Edit visa
                      </button>
                      <button
                        type="button"
                        className="visa-delete"
                        disabled={busy}
                        onClick={() =>
                          setAction({ kind: 'delete', id: visa.id })
                        }
                      >
                        Delete visa
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {(pageCount > 1 || page > 1) && (
              <nav className="visa-actions" aria-label="Visa pages">
                <button
                  type="button"
                  disabled={busy || page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                Page {page} of {pageCount}
                <button
                  type="button"
                  disabled={busy || page >= pageCount}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )
      )}
    </section>
  );
}
