import { sessionBaseQuery } from '../shared/lib/sessionBaseQuery';
import { createApi } from '@reduxjs/toolkit/query/react';
import type {
  IEmployee,
  EmployeeUpdate,
  Visa,
  VisaPage,
  CreateVisaInput,
  UpdateVisaInput,
} from '../types/type';

type VisaItem = { employeeId: string; visaId: string };

const visaPath = (employeeId: string) =>
  `/employees/${encodeURIComponent(employeeId)}/visas`;

const invalidateVisas = (
  _result: unknown,
  error: unknown,
  { employeeId }: { employeeId: string },
) =>
  error
    ? []
    : [
        { type: 'visas' as const, id: employeeId },
        { type: 'users' as const, id: employeeId },
      ];

export const usersApi = createApi({
  reducerPath: 'usersApi',
  baseQuery: sessionBaseQuery,
  tagTypes: ['users', 'visas'],
  endpoints: (builder) => ({
    getUsers: builder.query<IEmployee[], void>({
      query: () => ({
        url: '/users',
      }),
      providesTags: ['users'],
    }),

    getEmployeeDetails: builder.query<IEmployee, string>({
      query: (id) => ({
        url: `/users/${id}`,
      }),
      providesTags: (result, error, id) => [{ type: 'users', id }],
    }),

    getVisas: builder.query<VisaPage, { employeeId: string; page: number }>({
      query: ({ employeeId, page }) => ({
        url: visaPath(employeeId),
        params: { page, limit: 10 },
      }),
      providesTags: (_result, _error, { employeeId }) => [
        { type: 'visas', id: employeeId },
      ],
    }),

    createVisa: builder.mutation<
      Visa,
      { employeeId: string; input: CreateVisaInput }
    >({
      query: ({ employeeId, input }) => ({
        url: visaPath(employeeId),
        method: 'POST',
        body: input,
      }),
      invalidatesTags: invalidateVisas,
    }),

    updateVisa: builder.mutation<Visa, VisaItem & { patch: UpdateVisaInput }>({
      query: ({ employeeId, visaId, patch }) => ({
        url: `${visaPath(employeeId)}/${visaId}`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: invalidateVisas,
    }),

    deleteVisa: builder.mutation<void, VisaItem>({
      query: ({ employeeId, visaId }) => ({
        url: `${visaPath(employeeId)}/${visaId}`,
        method: 'DELETE',
      }),
      invalidatesTags: invalidateVisas,
    }),

    updateEmployee: builder.mutation<
      IEmployee,
      { id: string; update: EmployeeUpdate }
    >({
      query: ({ id, update }) => ({
        url: `/users/${id}`,
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: update,
      }),
      invalidatesTags: (result, error, { id }) => [
        'users',
        { type: 'users', id },
      ],
    }),

    updateEmployeeRole: builder.mutation<
      IEmployee,
      { id: string; newRole: string }
    >({
      query: ({ id, newRole }) => ({
        url: `/users/${id}/role`,
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: { newRole },
      }),
      invalidatesTags: ['users'],
    }),
  }),
});

export const {
  useGetUsersQuery,
  useGetEmployeeDetailsQuery,
  useGetVisasQuery,
  useCreateVisaMutation,
  useUpdateVisaMutation,
  useDeleteVisaMutation,
  useUpdateEmployeeMutation,
  useUpdateEmployeeRoleMutation,
} = usersApi;
