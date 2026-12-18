import React, { lazy, Suspense, useState, useMemo, useCallback } from 'react';
import { Header } from '@shared/ui';
import { canEdit, getErrorMessage } from '@shared/lib';
import { useParams } from 'react-router-dom';
import { useGetEmployeeDetailsQuery } from '../features/usersApi';
import { useGetHeaderProps } from '@shared/lib';
import Loading from '@/shared/ui/Loading';
import AccessDenied from '@/shared/ui/AccessDenied';

const VisaEditorList = lazy(() => import('@features/edit/ui/VisaEditorList'));
const AvatarSection = lazy(() => import('@shared/ui/AvatarSection'));

const EmployeeView = lazy(async () => {
  const module = await import('@shared/ui/EmployeeView');
  return { default: module.EmployeeView };
});

const EmployeeEditForm = lazy(async () => {
  const module = await import('@features/edit/ui/EmployeeEditForm');
  return { default: module.EmployeeEditForm };
});

export default function Details(): React.ReactElement {
  const [isEditing, setIsEditing] = useState<boolean>(false);

  const {
    loggedUser,
    isAdmin,
    isLoading: isHeaderLoading,
  } = useGetHeaderProps();
  const { id } = useParams<{ id: string }>();

  const {
    data: viewedEmployee,
    isLoading,
    isFetching,
    isError,
    error,
  } = useGetEmployeeDetailsQuery(id!, { skip: !id });

  const canUserEdit = useMemo(() => {
    if (!loggedUser || !viewedEmployee) return false;
    return canEdit(loggedUser, viewedEmployee);
  }, [loggedUser, viewedEmployee]);

  const handleExitEdit = useCallback(() => {
    setIsEditing(false);
  }, []);

  const handleEditClick = () => {
    setIsEditing(true);
  };

  const handleCopyLink = () => {
    if (loggedUser) {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  if (isHeaderLoading) {
    return <Loading />;
  }

  if (isLoading || (isFetching && viewedEmployee?._id !== id)) {
    return (
      <>
        <Header loggedInUser={loggedUser} isAdmin={isAdmin} />
        <main>
          <Loading />
        </main>
      </>
    );
  }

  if (isError || !viewedEmployee) {
    const forbidden = error && 'status' in error && error.status === 403;
    return (
      <>
        <Header loggedInUser={loggedUser} isAdmin={isAdmin} />
        <main>
          {forbidden ? (
            <AccessDenied />
          ) : (
            <h1>{error ? getErrorMessage(error) : 'Employee not found'}</h1>
          )}
        </main>
      </>
    );
  }

  return (
    <>
      <Header loggedInUser={loggedUser} isAdmin={isAdmin} />
      <section className="user-details">
        <Suspense fallback={<Loading />}>
          <AvatarSection
            user={viewedEmployee}
            canEdit={canUserEdit}
            onEditClick={handleEditClick}
            onCopyLink={handleCopyLink}
          />
        </Suspense>

        <div className="profile-content" key={viewedEmployee._id}>
          <Suspense fallback={<Loading />}>
            {isEditing && canUserEdit ? (
              <EmployeeEditForm
                user={viewedEmployee}
                onCancel={handleExitEdit}
              />
            ) : (
              <EmployeeView user={viewedEmployee} />
            )}
          </Suspense>
          {(canUserEdit || loggedUser?._id === viewedEmployee._id) && (
            <Suspense fallback={<Loading />}>
              <VisaEditorList employeeId={viewedEmployee._id} />
            </Suspense>
          )}
        </div>
      </section>
    </>
  );
}
