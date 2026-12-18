import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { EmployeeView } from './EmployeeView';
import { employeeViewMockUser } from './test-mocks';

afterEach(() => {
  cleanup();
});

vi.mock('@features/edit/ui/DetailRow', async (importOriginal) => {
  const { employeeViewDetailRowFactory } = await import('./test-mocks');
  return employeeViewDetailRowFactory(importOriginal);
});

describe('EmployeeView', () => {
  it('renders general info correctly', () => {
    render(<EmployeeView user={employeeViewMockUser} />);

    const deptRow = screen.getByTestId('detail-Department');
    expect(deptRow).toHaveTextContent('Engineering');

    const dobRow = screen.getByTestId('detail-Date-Birth');
    expect(dobRow).toHaveTextContent(
      new Intl.DateTimeFormat(undefined, { month: 'short' }).format(
        new Date(1999, 0, 1),
      ),
    );

    const managerRow = screen.getByTestId('detail-Manager');
    expect(managerRow).toHaveTextContent('John Doe');
  });

  it('renders contacts correctly', () => {
    render(<EmployeeView user={employeeViewMockUser} />);

    const phoneRow = screen.getByTestId('detail-Phone');
    expect(phoneRow).toHaveTextContent('123-456-7890');

    const emailRow = screen.getByTestId('detail-Email');
    expect(emailRow).toHaveTextContent('john.doe@example.com');
  });

  it('renders fallback text for missing manager or date of birth', () => {
    const userWithoutManagerDOB = {
      ...employeeViewMockUser,
      manager: undefined,
      date_birth: undefined,
    };

    render(<EmployeeView user={userWithoutManagerDOB} />);

    const managerRow = screen.getByTestId('detail-Manager');
    expect(managerRow).toHaveTextContent(/no manager assigned/i);

    const dobRow = screen.getByTestId('detail-Date-Birth');
    expect(dobRow).toHaveTextContent(/no date of birth/i);
  });
});
