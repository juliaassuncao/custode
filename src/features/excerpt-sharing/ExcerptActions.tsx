import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Copy, ExternalLink, Image as ImageIcon } from 'lucide-react';
import { ExcerptCardDialog } from './ExcerptCardDialog';
import type { CardExcerpt } from './card';
import { useReaderText } from '../../i18n/ReaderLocaleContext';
import { composeExcerpt } from './shareText';
import { useExcerptSelection } from './useExcerptSelection';
import styles from './ExcerptActions.module.scss';

type Excerpt = NonNullable<ReturnType<typeof useExcerptSelection>>;

export function ExcerptActions({ articleRef, chapter }: { articleRef: RefObject<HTMLElement>; chapter: number }) {
  const actionsRef = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<CardExcerpt | null>(null);
  const { locale } = useReaderText();
  const excerpt = useExcerptSelection(articleRef, actionsRef, !!card);
  return <>
    {excerpt && <ActionBar key={excerpt.text} excerpt={excerpt} chapter={chapter} actionsRef={actionsRef}
      openCard={() => setCard({ text: excerpt.text, chapter, locale })} />}
    {card && <ExcerptCardDialog excerpt={card} onClose={() => setCard(null)} />}
  </>;
}

function ActionBar({ excerpt, chapter, actionsRef, openCard }: {
  excerpt: Excerpt; chapter: number; actionsRef: RefObject<HTMLDivElement>; openCard: () => void;
}) {
  const { t, locale } = useReaderText();
  const payload = useMemo(() => composeExcerpt(excerpt.text, chapter, locale), [excerpt.text, chapter, locale]);
  const [feedback, setFeedback] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const bar = actionsRef.current!;
    const measure = () => setSize({ width: bar.offsetWidth, height: bar.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [actionsRef]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(payload.copy);
      setFeedback('copied');
    } catch {
      setFeedback('manual');
    }
  }

  const { anchor, left, top, width, height } = excerpt;
  const above = anchor.top - size.height - 8;
  const x = Math.max(left + 8, Math.min(anchor.left + (anchor.width - size.width) / 2, left + width - size.width - 8));
  const y = Math.max(top + 8, above >= top + 8 ? above : Math.min(anchor.bottom + 8, top + height - size.height - 8));
  return (
    <div ref={actionsRef} className={styles.bar} role="group" aria-label={t('Ações do trecho')}
      style={{ left: x, top: y, maxWidth: width - 16, maxHeight: height - 16,
        '--viewport-left': left + 'px', '--viewport-width': width + 'px',
        '--viewport-bottom': top + height + 'px' } as React.CSSProperties}>
      <div className={styles.row}>
        <a href={payload.intent} target="_blank" rel="noopener noreferrer" aria-label={t('Compartilhar no X')}>
          <ExternalLink aria-hidden size={16} /><span className={styles.fullLabel}>{t('Compartilhar no X')}</span><span className={styles.shortLabel}>{t('Postar no X')}</span>
        </a>
        <button type="button" onClick={copy} aria-label={t('Copiar trecho')}>
          <Copy aria-hidden size={16} /><span className={styles.fullLabel}>{t('Copiar trecho')}</span><span className={styles.shortLabel}>{t('Copiar')}</span>
        </button>
        <button type="button" aria-haspopup="dialog" onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          openCard();
        }}><ImageIcon aria-hidden size={16} />{t('Criar imagem')}</button>
      </div>
      {payload.exceedsStandardLimit && <small>
        {t('O trecho com créditos pode passar de 280 caracteres.')}
        {' '}{t('Para trechos longos, recomendamos criar uma imagem.')}
        {' '}{t('Se o texto não abrir completo, copie o trecho e cole no compositor.')}
        {' '}<a href="https://x.com/compose/post" target="_blank" rel="noopener noreferrer">{t('Abrir compositor do X')}</a>
      </small>}
      <span role="status">{feedback === 'copied' && t('Trecho copiado com créditos.')}</span>
      {feedback === 'manual' && <label>{t('Não foi possível copiar. Selecione o texto abaixo e copie manualmente.')}
        <textarea readOnly value={payload.copy} onFocus={event => event.currentTarget.select()} />
      </label>}
    </div>
  );
}
