import React, { useState } from 'react';
import type { CreateVisaInput, UpdateVisaInput, Visa } from '@/types/type';
import {
  useCreateVisaMutation,
  useUpdateVisaMutation,
} from '@/features/usersApi';
import { getErrorMessage } from '@/shared/lib/core';
import { toVisaInput, validateVisaInput } from '@/shared/lib/visa';

const fields = [
  { name: 'issuing_country', label: 'Issuing Country', type: 'text' },
  { name: 'type', label: 'Type', type: 'text' },
  { name: 'start_date', label: 'Start Date', type: 'date' },
  { name: 'end_date', label: 'End Date', type: 'date' },
] as const;

interface VisaFormProps {
  employeeId: string;
  visa?: Visa;
  onSaved: () => void;
  onCancel: () => void;
}

export default function VisaForm({
  employeeId,
  visa,
  onSaved,
  onCancel,
}: VisaFormProps) {
  const [draft, setDraft] = useState<CreateVisaInput>(() =>
    visa
      ? toVisaInput(visa)
      : {
          issuing_country: '',
          type: '',
          start_date: '',
          end_date: '',
        },
  );
  const [submitted, setSubmitted] = useState(false);
  const [createVisa, create] = useCreateVisaMutation();
  const [updateVisa, update] = useUpdateVisaMutation();
  const mutation = visa ? update : create;
  const errors = validateVisaInput(draft);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (mutation.isLoading || Object.keys(errors).length) return;

    const input = toVisaInput(draft);
    if (visa) {
      const patch: UpdateVisaInput = {};
      for (const { name } of fields) {
        if (input[name] !== visa[name]) patch[name] = input[name];
      }
      if (Object.keys(patch).length) {
        const result = await updateVisa({ employeeId, visaId: visa.id, patch });
        if (result.error) return;
      }
    } else {
      const result = await createVisa({ employeeId, input });
      if (result.error) return;
    }
    onSaved();
  }

  return (
    <form className="visa-form" onSubmit={save} noValidate>
      <fieldset disabled={mutation.isLoading}>
        <legend>{visa ? 'Edit visa' : 'New visa'}</legend>
        <div className="visa-form__fields">
          {fields.map(({ name, label, type }) => {
            const error = submitted && errors[name];
            return (
              <div key={name}>
                <label htmlFor={`visa-${name}`}>{label}</label>
                <input
                  id={`visa-${name}`}
                  name={name}
                  type={type}
                  required
                  value={draft[name]}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `visa-error-${name}` : undefined}
                  onChange={(event) => {
                    if (mutation.error) mutation.reset();
                    setDraft({ ...draft, [name]: event.target.value });
                  }}
                />
                {error && (
                  <span
                    id={`visa-error-${name}`}
                    className="form-error"
                    role="alert"
                  >
                    {error}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {mutation.error && (
          <p role="alert" className="form-error">
            {getErrorMessage(mutation.error)}
          </p>
        )}
        <div className="visa-actions">
          <button type="submit" className="visa-primary">
            {mutation.isLoading ? 'Saving...' : 'Save visa'}
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
