import {
  EmployeeEditAction,
  EmployeeEditActionType,
  EmployeeFormState,
  FormState,
  SetFieldAction,
} from './state.types';

export function editReducer(
  state: FormState,
  action: EmployeeEditAction,
): FormState {
  switch (action.type) {
    case EmployeeEditActionType.SET_FIELD:
      return {
        ...state,
        formData: { ...state.formData, [action.field]: action.value },
      };
    default:
      return state;
  }
}

export const setField = <K extends keyof EmployeeFormState>(
  field: K,
  value: EmployeeFormState[K],
): SetFieldAction<K> => ({
  type: EmployeeEditActionType.SET_FIELD,
  field,
  value,
});
