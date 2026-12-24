import React from 'react';
import {View, TouchableOpacity} from 'react-native';
import {Text} from 'react-native-paper';
import {Controller, useFormContext} from 'react-hook-form';

import type {ParameterDefinition} from '../../types/pal';
import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {t} from '../../locales';
import {createStyles} from './styles';

interface DynamicDateTimeTagFieldProps {
  parameter: ParameterDefinition;
  disabled?: boolean;
  error?: string;
}

export const DynamicDateTimeTagField: React.FC<
  DynamicDateTimeTagFieldProps
> = ({parameter, disabled = false, error}) => {
  const l10n = React.useContext(L10nContext);
  const theme = useTheme();
  const styles = createStyles(theme);
  const {control} = useFormContext();

  const handleInsertDateTime = (onChange: (value: string) => void) => {
    onChange('{{datetime}}');
  };

  return (
    <View style={styles.field}>
      <Text style={theme.fonts.titleMediumLight}>
        {parameter.label}
        {parameter.required && '*'}
      </Text>
      {parameter.description && (
        <Text style={styles.sublabel}>{parameter.description}</Text>
      )}

      <Controller
        control={control}
        name={parameter.key}
        rules={{
          required: parameter.required
            ? t(l10n.misc.requiredField, {name: parameter.label})
            : false,
        }}
        render={({field: {onChange, value}}) => (
          <View>
            <TouchableOpacity
              style={[
                styles.dateTimeButton,
                error
                  ? styles.dateTimeButtonError
                  : styles.dateTimeButtonNormal,
                disabled && styles.dateTimeButtonDisabled,
              ]}
              onPress={() => !disabled && handleInsertDateTime(onChange)}
              disabled={disabled}
              testID={`dynamic-datetime-${parameter.key}`}>
              {value === '{{datetime}}' ? (
                <View style={styles.dateTimeTagContainer}>
                  <Text
                    style={[theme.fonts.bodyMedium, styles.dateTimeTagText]}>
                    {l10n.misc.dateTag}
                  </Text>
                  <Text
                    style={[theme.fonts.bodySmall, styles.dateTimeTagSubtext]}>
                    {l10n.misc.dateTagDetail}
                  </Text>
                </View>
              ) : (
                <Text
                  style={[
                    theme.fonts.bodyMedium,
                    styles.dateTimePlaceholderText,
                  ]}>
                  {parameter.placeholder || l10n.misc.dateTagInsert}
                </Text>
              )}
            </TouchableOpacity>

            {error && (
              <Text style={[theme.fonts.bodySmall, styles.errorText]}>
                {error}
              </Text>
            )}
          </View>
        )}
      />
    </View>
  );
};
