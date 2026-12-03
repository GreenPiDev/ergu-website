import { CaretDownIcon } from '@phosphor-icons/react/dist/csr/CaretDown';
import { type FocusEvent, type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FacilityProduct, ProductId } from '../../../content/products';
import styles from './CategoryFilter.module.css';

export type CategoryOption = { id: ProductId; labelKey: FacilityProduct['labelKey']; count: number };

type CategoryFilterProps = {
  options: CategoryOption[];
  /** Seçili kategoriler; boşsa hepsi gösterilir. */
  selected: ProductId[];
  onChange: (next: ProductId[]) => void;
};

/**
 * Kategoriye göre çoklu seçim. Düğme açılır listeyi açar, her seçeneğin başında onay kutusu ve ürün sayısı durur.
 * Açılır-kapanır (disclosure) düzen: düğme `aria-expanded`, içerik yerel onay kutularıdır. Dışarı tıklama, odağın
 * listeden çıkması ve Esc listeyi kapatır; Esc paneli kapatmaz.
 */
export function CategoryFilter({ options, selected, onChange }: CategoryFilterProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  // Liste, panelin altında kalan alana sığar (telefonda panel alçaktır): taşan kısım listenin içinde kayar.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const panel = trigger?.closest('aside');
    if (!isOpen || !trigger || !panel) return;
    const measure = () => {
      const gap = 8;
      setMaxHeight(Math.max(0, panel.getBoundingClientRect().bottom - trigger.getBoundingClientRect().bottom - gap * 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  const close = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    close(true);
  };

  // Odak Tab ile dışarı çıkınca kapanır. Hedefsiz blur (Safari tıklanan onay kutusuna odak vermez) dışarı tıklamaya
  // kalır.
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !event.currentTarget.contains(next)) setIsOpen(false);
  };

  // Seçim menüdeki sırayı korur.
  const toggle = (id: ProductId) => {
    const isOn = (optionId: ProductId) => (optionId === id ? !selected.includes(id) : selected.includes(optionId));
    onChange(options.filter((option) => isOn(option.id)).map((option) => option.id));
  };

  const single = selected.length === 1 ? options.find((option) => option.id === selected[0]) : undefined;
  const summary =
    selected.length === 0
      ? t('home.facilityProducts.allCategories')
      : single
        ? t(single.labelKey)
        : t('home.facilityProducts.categoriesSelected', { count: selected.length });

  return (
    <div ref={rootRef} className={styles.root} onKeyDown={handleKeyDown} onBlur={handleBlur}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={isOpen}
        aria-controls={popoverId}
        data-active={selected.length > 0 || undefined}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className={styles.triggerText}>
          <span className={styles.triggerLabel}>{t('home.facilityProducts.categoryField')}</span>
          <span className={styles.triggerValue}>{summary}</span>
        </span>
        <CaretDownIcon className={styles.caret} aria-hidden="true" />
      </button>

      <div
        id={popoverId}
        className={styles.popover}
        data-open={isOpen}
        inert={!isOpen}
        style={maxHeight === null ? undefined : { maxBlockSize: `${maxHeight}px` }}
      >
        <fieldset className={styles.fieldset}>
          <legend className={styles.srOnly}>{t('home.facilityProducts.categoriesLabel')}</legend>
          <ul className={styles.options} data-lenis-prevent>
            {options.map((option) => (
              <li key={option.id}>
                <label className={styles.option}>
                  <input
                    type="checkbox"
                    className={styles.input}
                    checked={selected.includes(option.id)}
                    onChange={() => toggle(option.id)}
                  />
                  <span className={styles.box} aria-hidden="true" />
                  <span className={styles.optionName}>{t(option.labelKey)}</span>
                  <span className={styles.optionCount}>{option.count}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.footerButton}
            disabled={selected.length === 0}
            onClick={() => onChange([])}
          >
            {t('home.facilityProducts.clearCategories')}
          </button>
          <button type="button" className={styles.footerButton} data-primary onClick={() => close(true)}>
            {t('home.facilityProducts.doneCategories')}
          </button>
        </div>
      </div>
    </div>
  );
}
