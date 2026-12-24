import React from 'react';

import {Controller, useFormContext} from 'react-hook-form';

import type {ParameterDefinition} from '../../types/pal';

import {Selector, SelectorOption} from '..';
import {L10nContext} from '../../utils';
import {t} from '../../locales';

interface DynamicOptionFieldProps {
  parameter: ParameterDefinition;
  disabled?: boolean;
  error?: string;
}

/**
 * Dynamic field for parameters with predefined options (single-select).
 */
export const DynamicOptionField: React.FC<DynamicOptionFieldProps> = ({
  parameter,
  disabled = false,
  error,
}) => {
  const l10n = React.useContext(L10nContext);
  const {control} = useFormContext();

  // Convert parameter options to selector options
  const options: SelectorOption[] = (parameter.options || []).map(option => ({
    label: option,
    value: option,
  }));

  return (
    <Controller
      control={control}
      name={parameter.key}
      rules={{
        required: parameter.required
          ? t(l10n.misc.requiredField, {name: parameter.label})
          : false,
      }}
      render={({field: {onChange, value}}) => (
        <Selector
          options={options}
          value={value || ''}
          onChange={onChange}
          label={parameter.label}
          sublabel={parameter.description}
          placeholder={t(l10n.misc.selectParameter, {name: parameter.label})}
          disabled={disabled}
          required={parameter.required}
          error={!!error}
          helperText={error}
          testID={`dynamic-option-${parameter.key}`}
        />
      )}
    />
  );
};
