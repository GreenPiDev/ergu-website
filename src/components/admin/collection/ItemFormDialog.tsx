import { zodResolver } from '@hookform/resolvers/zod';
import { ImageSquareIcon } from '@phosphor-icons/react/dist/csr/ImageSquare';
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle';
import { type ChangeEvent, type DragEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { type FieldError, type FieldErrors, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { Locale } from '../../../i18n/locale';
import { AdminDialog } from '../AdminDialog';
import { LocaleTabs } from '../LocaleTabs';
import {
  type AdminCollection,
  type AdminItem,
  createTextItem,
  type ItemText,
  type LocalizedText,
  updateItem,
  uploadItem,
} from './collectionAdminApi';
import { collectionErrorKey } from './collectionErrors';
import styles from './ItemFormDialog.module.css';
import { MAX_SOURCE_BYTES, prepareImage } from './prepareImage';

// Sınırlar ve kurallar `server/collectionText.ts` ile aynıdır.
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1000;
const COUNTRY_MAX = 80;
// Boş zorunlu alanın hata mesajı; ekrandaki metin çeviriden gelir.
const REQUIRED = 'required';

type TextFieldName = 'country' | 'title' | 'description';
const FIELD_MAX: Record<TextFieldName, number> = { country: COUNTRY_MAX, title: TITLE_MAX, description: DESCRIPTION_MAX };

/** Formda ülke her zaman bulunur, ülke alanı olmayan koleksiyonda boş kalır ve gönderilmez. */
type ItemTextInput = { title: LocalizedText; description: LocalizedText; country: LocalizedText };

/** Zorunluluk yalnızca Türkçe içindir: İngilizce boşsa İngilizce sitede Türkçe metin görünür. */
function createItemTextSchema(collection: AdminCollection) {
  const text = (max: number, required = false) => {
    const base = z.string().trim().max(max);
    return required ? base.min(1, REQUIRED) : base;
  };
  const localized = (max: number, requiredTr = false) => z.object({ tr: text(max, requiredTr), en: text(max) });
  return z.object({
    title: localized(TITLE_MAX, Boolean(collection.requireTitle)),
    description: localized(DESCRIPTION_MAX),
    country: localized(COUNTRY_MAX, Boolean(collection.hasCountry)),
  });
}

const emptyText = (): LocalizedText => ({ tr: '', en: '' });

export type ItemFormMode = { kind: 'create' } | { kind: 'edit'; item: AdminItem };

type Phase = 'idle' | 'preparing' | 'uploading' | 'saving';

type ItemFormDialogProps = {
  collection: AdminCollection;
  mode: ItemFormMode;
  onClose: () => void;
  onSaved: (item: AdminItem) => void;
  /** Ülke alanında önerilen, koleksiyonda zaten kullanılan ülke adları. Aynı ülke tek grupta toplansın diye. */
  countrySuggestions?: Record<Locale, string[]>;
};

function hasLocaleError(errors: FieldErrors<ItemTextInput>, locale: Locale) {
  return Boolean(errors.title?.[locale] || errors.description?.[locale] || errors.country?.[locale]);
}

export function ItemFormDialog({ collection, mode, onClose, onSaved, countrySuggestions }: ItemFormDialogProps) {
  const { t } = useTranslation('admin');
  const { id } = collection;
  const formId = useId();
  const isEdit = mode.kind === 'edit';

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeLocale, setActiveLocale] = useState<Locale>('tr');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isBusy = phase !== 'idle';

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ItemTextInput>({
    resolver: zodResolver(useMemo(() => createItemTextSchema(collection), [collection])),
    defaultValues: isEdit
      ? {
          title: { ...mode.item.title },
          description: { ...mode.item.description },
          country: { ...(mode.item.country ?? emptyText()) },
        }
      : { title: emptyText(), description: emptyText(), country: emptyText() },
  });
  const values = useWatch({ control });

  // Önizleme adresi yeni dosya seçilince ve pencere kapanınca serbest bırakılır.
  const previewUrlRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    setSubmitError(null);
    if (!picked.type.startsWith('image/')) {
      setFileError(t(`${id}.errors.unreadable`));
      return;
    }
    if (picked.size > MAX_SOURCE_BYTES) {
      setFileError(t(`${id}.errors.tooLarge`));
      return;
    }
    setFileError(null);
    setFile(picked);
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(picked);
    setPreviewUrl(previewUrlRef.current);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (!isBusy) pickFile(event.dataTransfer.files[0]);
  };

  const onSubmit = handleSubmit(
    async ({ title, description, country }) => {
      setSubmitError(null);
      const text: ItemText = collection.hasCountry ? { title, description, country } : { title, description };
      try {
        if (isEdit) {
          setPhase('saving');
          onSaved(await updateItem(collection, mode.item.id, text));
          return;
        }
        if (!collection.image) {
          setPhase('saving');
          onSaved(await createTextItem(collection, text));
          return;
        }
        if (!file) {
          setFileError(t(`${id}.form.fileRequired`));
          return;
        }
        setPhase('preparing');
        const image = await prepareImage(file, collection.image);
        setPhase('uploading');
        setProgress(0);
        const item = await uploadItem(collection, image, text, (ratio) => {
          setProgress(ratio);
          if (ratio >= 1) setPhase('saving');
        });
        onSaved(item);
      } catch (error) {
        setSubmitError(t(`${id}.errors.${collectionErrorKey(error)}`));
        setPhase('idle');
      }
    },
    (fieldErrors) => {
      // Hatalı alan diğer sekmedeyse o sekmeye geçilir.
      if (!hasLocaleError(fieldErrors, activeLocale)) {
        const other = activeLocale === 'tr' ? 'en' : 'tr';
        if (hasLocaleError(fieldErrors, other)) setActiveLocale(other);
      }
      if (!isEdit && collection.image && !file) setFileError(t(`${id}.form.fileRequired`));
    },
  );

  const fieldErrorText = (error: FieldError, max: number) =>
    error.message === REQUIRED ? t(`${id}.form.required`) : t(`${id}.form.tooLong`, { max });

  const isRequired = (name: TextFieldName, locale: Locale) =>
    locale === 'tr' && ((name === 'title' && collection.requireTitle) || (name === 'country' && collection.hasCountry));

  /** Bir dildeki tek metin alanı: etiket, karakter sayacı, hata. Ülke alanı kullanılan ülkeleri önerir. */
  const renderTextField = (name: TextFieldName, locale: Locale) => {
    const fieldId = `${formId}-${name}-${locale}`;
    const max = FIELD_MAX[name];
    const error = errors[name]?.[locale];
    const length = values[name]?.[locale]?.length ?? 0;
    const suggestions = name === 'country' ? (countrySuggestions?.[locale] ?? []) : [];
    const listId = suggestions.length > 0 ? `${fieldId}-suggestions` : undefined;
    const inputProps = {
      id: fieldId,
      className: name === 'description' ? `${styles.input} ${styles.textarea}` : styles.input,
      lang: locale,
      maxLength: max,
      disabled: isBusy,
      'aria-invalid': error ? true : undefined,
      'aria-required': isRequired(name, locale) || undefined,
      'aria-describedby': error ? `${fieldId}-error` : undefined,
      ...register(`${name}.${locale}`),
    };
    return (
      <div className={styles.field}>
        <div className={styles.labelRow}>
          <label className={styles.label} htmlFor={fieldId}>
            {t(`${id}.form.${name}Label`)}{' '}
            {!isRequired(name, locale) && <span className={styles.optional}>({t(`${id}.form.optional`)})</span>}
          </label>
          <span className={styles.counter} aria-hidden="true">
            {length} / {max}
          </span>
        </div>
        {name === 'description' ? (
          <textarea {...inputProps} rows={4} />
        ) : (
          <input {...inputProps} type="text" list={listId} autoComplete="off" />
        )}
        {listId && (
          <datalist id={listId}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        )}
        {error && (
          <p id={`${fieldId}-error`} className={styles.fieldError}>
            {fieldErrorText(error, max)}
          </p>
        )}
      </div>
    );
  };

  const busyLabel = {
    idle: '',
    preparing: t(`${id}.form.preparing`),
    uploading: t(`${id}.form.uploading`, { percent: Math.round(progress * 100) }),
    saving: t(`${id}.form.saving`),
  }[phase];

  // Ekran okuyucuya yalnızca aşama değişimi okunur, yüzde her an değiştiği için okunmaz.
  const phaseAnnouncement = {
    idle: '',
    preparing: t(`${id}.form.preparing`),
    uploading: t(`${id}.form.uploadingStatus`),
    saving: t(`${id}.form.saving`),
  }[phase];

  return (
    <AdminDialog
      title={t(isEdit ? `${id}.form.editTitle` : `${id}.form.createTitle`)}
      closeLabel={t(`${id}.form.close`)}
      isBusy={isBusy}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={onSubmit} noValidate aria-busy={isBusy}>
        {collection.image && isEdit && mode.item.thumbUrl && (
          <img className={styles.currentImage} src={mode.item.thumbUrl} alt="" />
        )}
        {collection.image && !isEdit && (
          <div className={styles.fileField}>
            <span className={styles.label} id={`${formId}-file-label`}>
              {t(`${id}.form.file`)}
            </span>
            <label
              className={styles.dropZone}
              data-dragging={isDragging || undefined}
              data-invalid={fileError ? true : undefined}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <input
                className={styles.fileInput}
                type="file"
                accept="image/*"
                disabled={isBusy}
                aria-labelledby={`${formId}-file-label ${formId}-file-action`}
                aria-describedby={`${formId}-file-hint${fileError ? ` ${formId}-file-error` : ''}`}
                aria-invalid={fileError ? true : undefined}
                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                  pickFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              {previewUrl ? (
                <img className={styles.preview} src={previewUrl} alt={t(`${id}.form.previewAlt`)} />
              ) : (
                <ImageSquareIcon className={styles.dropIcon} aria-hidden="true" weight="light" />
              )}
              <span className={styles.dropCopy}>
                <span id={`${formId}-file-action`} className={styles.dropAction}>
                  {t(file ? `${id}.form.change` : `${id}.form.choose`)}
                </span>
                {file && <span className={styles.fileName}>{file.name}</span>}
                <span id={`${formId}-file-hint`} className={styles.hint}>
                  {t(`${id}.form.dropHint`)}
                </span>
              </span>
            </label>
            {fileError && (
              <p id={`${formId}-file-error`} className={styles.fieldError}>
                {fileError}
              </p>
            )}
          </div>
        )}

        <LocaleTabs
          label={t(`${id}.form.languages`)}
          idPrefix={`${formId}-locale`}
          active={activeLocale}
          onChange={setActiveLocale}
          tabLabel={(locale) => t(`${id}.form.tabs.${locale}`)}
          hasError={(locale) => hasLocaleError(errors, locale)}
          errorHint={t(`${id}.form.tabHasError`)}
          renderPanel={(locale) => (
            <>
              {collection.hasCountry && renderTextField('country', locale)}
              {renderTextField('title', locale)}
              {renderTextField('description', locale)}
            </>
          )}
        />

        <p className={styles.hint}>{t(`${id}.form.textHint`)}</p>

        <p className={styles.alert} role="alert">
          {submitError && (
            <>
              <WarningCircleIcon aria-hidden="true" weight="fill" />
              {submitError}
            </>
          )}
        </p>

        {phase === 'uploading' && (
          <progress className={styles.progress} max={1} value={progress} aria-label={busyLabel} />
        )}

        <div className={styles.actions}>
          <button className={styles.secondary} type="button" onClick={onClose} disabled={isBusy}>
            {t(`${id}.form.cancel`)}
          </button>
          <button className={styles.primary} type="submit" disabled={isBusy}>
            {isBusy ? busyLabel : t(isEdit ? `${id}.form.submitEdit` : `${id}.form.submitCreate`)}
          </button>
        </div>
        <p className={styles.visuallyHidden} aria-live="polite">
          {phaseAnnouncement}
        </p>
      </form>
    </AdminDialog>
  );
}
