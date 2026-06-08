// CREATE/EDIT pattern: one form, useMutation (create when no id, update when id).
// Client-side field validation is inline; the SAVE (API) error is GLOBAL (auto
// popup) — no inline server-error UI. Navigate back on success. See CONVENTIONS.md.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button, Input, Loader, Screen } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useTheme } from '@core/theme';
import { required, runValidators, type ValidationKey } from '@core/utils';

import { useSampleDetail, useSaveSample } from '../hooks/useSample';
import type { SampleStackParamList } from '../types';

type Props = NativeStackScreenProps<SampleStackParamList, 'SampleForm'>;

interface FieldErrors {
  name?: ValidationKey;
  description?: ValidationKey;
}

export const SampleFormScreen = ({ route, navigation }: Props): JSX.Element => {
  const id = route.params?.id;
  const isEditing = Boolean(id);
  const { t } = useTranslation();
  const theme = useTheme();

  const detail = useSampleDetail(id ?? '');
  const save = useSaveSample(id);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (detail.data) {
      setName(detail.data.name);
      setDescription(detail.data.description);
    }
  }, [detail.data]);

  if (isEditing && detail.isLoading) {
    return (
      <Screen scroll={false}>
        <Loader />
      </Screen>
    );
  }

  const onSubmit = (): void => {
    const next: FieldErrors = {
      name: runValidators(name, [required]),
      description: runValidators(description, [required]),
    };
    setErrors(next);
    if (next.name || next.description) return;
    // Save errors surface via the GLOBAL popup; on success, go back.
    save.mutate(
      { name: name.trim(), description: description.trim() },
      { onSuccess: () => navigation.goBack() },
    );
  };

  return (
    <Screen>
      <Input
        label={t('sample.nameLabel')}
        value={name}
        onChangeText={setName}
        error={errors.name ? t(errors.name) : undefined}
      />
      <Input
        label={t('sample.descriptionLabel')}
        value={description}
        onChangeText={setDescription}
        error={errors.description ? t(errors.description) : undefined}
        multiline
        numberOfLines={4}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
      />

      <Button
        title={t('common.save')}
        loading={save.isPending}
        onPress={onSubmit}
        style={{ marginTop: theme.spacing.md }}
      />
    </Screen>
  );
};
