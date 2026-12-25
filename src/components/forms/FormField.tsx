import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import {
  Checkbox,
  Input,
  PasswordInput,
  type CheckboxProps,
  type InputProps,
} from '@/components/ui';

type FormFieldControlProps = Omit<
  InputProps,
  'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'error' | 'ref'
>;

export interface FormFieldProps<TFieldValues extends FieldValues> extends FormFieldControlProps {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  /** Renders the shared PasswordInput (with visibility toggle) instead of Input. */
  password?: boolean;
}

/**
 * Connects the shared Input / PasswordInput primitives to a React Hook Form control,
 * including the accessible error message rendered by the primitive itself.
 */
export function FormField<TFieldValues extends FieldValues>({
  control,
  name,
  password = false,
  id,
  ...rest
}: FormFieldProps<TFieldValues>) {
  const { field, fieldState } = useController({ control, name });
  const shared = {
    ...rest,
    id: id ?? name,
    name: field.name,
    value: (field.value ?? '') as string,
    onChange: field.onChange,
    onBlur: field.onBlur,
    error: fieldState.error?.message,
  };

  if (password) {
    return <PasswordInput ref={field.ref} {...shared} />;
  }

  return <Input ref={field.ref} {...shared} />;
}

type FormCheckboxControlProps = Omit<
  CheckboxProps,
  'name' | 'value' | 'checked' | 'defaultChecked' | 'onChange' | 'onBlur' | 'error' | 'ref'
>;

export interface FormCheckboxProps<TFieldValues extends FieldValues>
  extends FormCheckboxControlProps {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
}

/** Connects the shared Checkbox primitive to a React Hook Form boolean field. */
export function FormCheckbox<TFieldValues extends FieldValues>({
  control,
  name,
  ...rest
}: FormCheckboxProps<TFieldValues>) {
  const { field, fieldState } = useController({ control, name });

  return (
    <Checkbox
      ref={field.ref}
      name={field.name}
      checked={Boolean(field.value)}
      onChange={field.onChange}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
      {...rest}
    />
  );
}
