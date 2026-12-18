import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Details from './Details';
import {
  canEditMock,
  detailsLoggedUser,
  detailsViewedEmployee,
  getLoggedInUserMock,
  useGetHeaderPropsMock,
  useGetEmployeeDetailsQueryMock,
  useGetUsersQueryMock,
  useParamsMock,
} from './test-mocks';

vi.mock(
  'react-router-dom',
  async () => (await import('./test-mocks')).detailsRouterModule,
);

vi.mock(
  '../features/usersApi',
  async () => (await import('./test-mocks')).detailsUsersApiModule,
);

vi.mock(
  '@shared/lib',
  async () => (await import('./test-mocks')).detailsSharedLibModule,
);

vi.mock('@shared/ui', async (importOriginal) => {
  const { detailsSharedUiFactory } = await import('./test-mocks');
  return detailsSharedUiFactory(importOriginal);
});

vi.mock(
  '@shared/ui/AvatarSection',
  async () => (await import('./test-mocks')).detailsAvatarSectionModule,
);

vi.mock(
  '@shared/ui/EmployeeView',
  async () => (await import('./test-mocks')).detailsEmployeeViewModule,
);

vi.mock(
  '@features/edit',
  async () => (await import('./test-mocks')).detailsFeatureModule,
);

vi.mock(
  '@features/edit/ui/EmployeeEditForm',
  async () => (await import('./test-mocks')).detailsEmployeeEditFormModule,
);

vi.mock('@features/edit/ui/VisaEditorList', () => ({
  default: ({ employeeId }: { employeeId: string }) => (
    <div data-testid="visas">{employeeId}</div>
  ),
}));

describe('pages/Details', () => {
  const resolveLazySections = async () => {
    await act(async () => {
      await Promise.resolve();
    });
  };

  const setupBaseMocks = () => {
    useParamsMock.mockReturnValue({ id: detailsViewedEmployee._id });
    useGetUsersQueryMock.mockReturnValue({ data: [detailsLoggedUser] });
    getLoggedInUserMock.mockReturnValue(detailsLoggedUser);
    useGetHeaderPropsMock.mockReturnValue({
      loggedUser: detailsLoggedUser,
      isAdmin: true,
    });
    useGetEmployeeDetailsQueryMock.mockReturnValue({
      data: detailsViewedEmployee,
      isLoading: false,
      isError: false,
    });
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    canEditMock.mockReset();
    getLoggedInUserMock.mockReset();
    useGetHeaderPropsMock.mockReset();
    useParamsMock.mockReset();
    useGetUsersQueryMock.mockReset();
    useGetEmployeeDetailsQueryMock.mockReset();
  });

  it('renders loading state while employee details are loading', async () => {
    useParamsMock.mockReturnValue({ id: detailsViewedEmployee._id });
    useGetUsersQueryMock.mockReturnValue({ data: [detailsLoggedUser] });
    getLoggedInUserMock.mockReturnValue(detailsLoggedUser);
    useGetHeaderPropsMock.mockReturnValue({
      loggedUser: detailsLoggedUser,
      isAdmin: true,
    });

    useGetEmployeeDetailsQueryMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    });

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(Details));
    });
    await resolveLazySections();

    expect(container.textContent).toContain('Loading...');
    expect(container.textContent).not.toContain('Employee not found');

    await act(async () => {
      root.unmount();
    });
  });

  it('shows access denied instead of cached employee details after a 403', async () => {
    setupBaseMocks();
    useGetEmployeeDetailsQueryMock.mockReturnValue({
      data: detailsViewedEmployee,
      isLoading: false,
      isError: true,
      error: { status: 403, data: { error: 'Forbidden' } },
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(Details));
    });
    expect(container.textContent).toContain('Not authorized');
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/main');
    expect(container.querySelector('[data-testid="employee-view"]')).toBeNull();
    await act(async () => {
      root.unmount();
    });
  });

  it('renders "Employee not found" when employee details query errors', async () => {
    useParamsMock.mockReturnValue({ id: detailsViewedEmployee._id });
    useGetUsersQueryMock.mockReturnValue({ data: [detailsLoggedUser] });
    getLoggedInUserMock.mockReturnValue(detailsLoggedUser);
    useGetHeaderPropsMock.mockReturnValue({
      loggedUser: detailsLoggedUser,
      isAdmin: true,
    });

    useGetEmployeeDetailsQueryMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    });

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(Details));
    });
    await resolveLazySections();

    expect(container.textContent).toContain('Employee not found');

    await act(async () => {
      root.unmount();
    });
  });

  it('shows another employee profile without edit controls for a read-only viewer', async () => {
    setupBaseMocks();
    canEditMock.mockReturnValue(false);
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(Details));
    });
    await resolveLazySections();
    expect(
      container.querySelector('[data-testid="employee-view"]'),
    ).not.toBeNull();
    expect(container.querySelector('button.avatar-section__edit')).toBeNull();
    expect(container.querySelector('[data-testid="visas"]')).toBeNull();
    expect(container.textContent).not.toContain('Not authorized');
    await act(async () => {
      root.unmount();
    });
  });

  it('lets employees manage their own visas without profile edit access', async () => {
    setupBaseMocks();
    canEditMock.mockReturnValue(false);
    useGetHeaderPropsMock.mockReturnValue({
      loggedUser: detailsViewedEmployee,
      isAdmin: false,
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(<Details />));
    await resolveLazySections();
    expect(container.querySelector('[data-testid="visas"]')?.textContent).toBe(
      detailsViewedEmployee._id,
    );
    expect(container.querySelector('button.avatar-section__edit')).toBeNull();
    await act(async () => root.unmount());
  });

  it('renders view mode and switches to edit mode when edit is clicked', async () => {
    setupBaseMocks();
    canEditMock.mockReturnValue(true);

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(Details));
    });

    expect(
      container.querySelector('[data-testid="employee-view"]'),
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="employee-edit-form"]'),
    ).toBeFalsy();

    const editBtn = container.querySelector(
      'button.avatar-section__edit',
    ) as HTMLButtonElement | null;
    expect(editBtn).toBeTruthy();
    expect(container.querySelector('[data-testid="visas"]')?.textContent).toBe(
      detailsViewedEmployee._id,
    );

    await act(async () => {
      editBtn!.click();
    });
    await resolveLazySections();

    expect(
      container.querySelector('[data-testid="employee-edit-form"]'),
    ).toBeTruthy();

    await act(async () => {
      root.unmount();
    });
  });

  it('copies link when clicked and then exits edit mode after save success', async () => {
    setupBaseMocks();
    canEditMock.mockReturnValue(true);
    localStorage.setItem('loggedInUser', 'admin@example.com');

    const writeTextMock = vi.fn();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(Details));
    });
    await resolveLazySections();

    const copyBtn = container.querySelector(
      'button.avatar-section__copy',
    ) as HTMLButtonElement;

    await act(async () => {
      copyBtn.click();
    });

    expect(writeTextMock).toHaveBeenCalledWith(window.location.href);

    const editBtn = container.querySelector(
      'button.avatar-section__edit',
    ) as HTMLButtonElement;

    await act(async () => {
      editBtn.click();
    });
    await resolveLazySections();

    const saveBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === 'Save success',
    ) as HTMLButtonElement | undefined;
    if (!saveBtn) throw new Error('Save success button not found');

    await act(async () => {
      saveBtn.click();
    });

    // After save succeeds, Details should exit edit mode.
    expect(
      container.querySelector('[data-testid="employee-view"]'),
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="employee-edit-form"]'),
    ).toBeFalsy();

    await act(async () => {
      root.unmount();
    });
  });
});
