import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { readerText } from '../../i18n/messages';
import { CardLayoutError, cardFormats, cardStyles, generateCard, type CardExcerpt, type CardOptions } from './card';
import styles from './ExcerptCardDialog.module.scss';

export function ExcerptCardDialog({ excerpt, onClose }: { excerpt: CardExcerpt; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [options, setOptions] = useState<CardOptions>({ style: 'editorial', format: 'adaptive', spoiler: false });
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ options: CardOptions; file?: File; url?: string; error?: string }>();
  const sharing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<CardOptions>();
  const t = (key: string) => readerText(excerpt.locale, key);
  const current = result?.options === options ? result : undefined;
  const shareData = current?.file ? { files: [current.file] } : undefined;
  const canShare = !!shareData && typeof navigator.share === 'function'
    && typeof navigator.canShare === 'function' && navigator.canShare(shareData);

  async function shareImage() {
    if (!canShare || !shareData || sharing.current) return;
    sharing.current = true;
    setBusy(true);
    setFailed(undefined);
    try {
      // Só o arquivo: destinos podem rejeitar ou ignorar texto e URL adicionais.
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(options);
    } finally {
      sharing.current = false;
      setBusy(false);
    }
  }

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    generateCard(excerpt, options, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      const file = new File([blob], `custode-${excerpt.chapter}-${excerpt.locale}-${options.style}-${options.format}.png`, { type: 'image/png' });
      url = URL.createObjectURL(file);
      setResult({ options, file, url });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ options, error: error instanceof CardLayoutError
        ? error.message : 'Não foi possível gerar a imagem. Tente novamente.' });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [excerpt, options, attempt]);

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }}>
    <header><h2 id={title}>{t('Criar imagem')}</h2>
      <button type="button" aria-label={t('Fechar')} onClick={onClose} autoFocus><X aria-hidden size={20} /></button>
    </header>
    <div className={styles.layout}>
      <div className={styles.preview} aria-busy={!current}>
        {current?.url && <img src={current.url} alt={['Custode', excerpt.text,
          readerText(excerpt.locale, 'Capítulo {number}', { number: excerpt.chapter }), 'jmedev',
          options.spoiler ? t('Contém spoiler') : ''].filter(Boolean).join(' · ')} />}
        <div role="status">{current?.error ? t(current.error) : !current && t('Gerando imagem…')}</div>
      </div>
      <div className={styles.controls}>
        <fieldset><legend>{t('Estilo visual')}</legend>
          <div className={styles.choices}>{(Object.keys(cardStyles) as Array<CardOptions['style']>).map(style =>
            <label key={style}><input type="radio" name="card-style" checked={options.style === style}
              onChange={() => setOptions({ ...options, style })} />
              <i aria-hidden style={{ background: cardStyles[style].paper, borderColor: cardStyles[style].detail }} />
              {t(cardStyles[style].label)}</label>)}</div>
        </fieldset>
        <label className={styles.format}>{t('Formato')}
          <select value={options.format} onChange={e => setOptions({ ...options, format: e.target.value as CardOptions['format'] })}>
            {Object.entries(cardFormats).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select>
        </label>
        <label className={styles.spoiler}><input type="checkbox" checked={options.spoiler}
          onChange={e => setOptions({ ...options, spoiler: e.target.checked })} />{t('Contém spoiler')}</label>
        {current?.error === 'Não foi possível gerar a imagem. Tente novamente.' &&
          <button type="button" onClick={() => { setResult(undefined); setAttempt(n => n + 1); }}>{t('Tentar novamente')}</button>}
        <div className={styles.actions}>
          {canShare && <button type="button" className={styles.download} disabled={busy} onClick={shareImage}>
            <Share2 aria-hidden size={18} />{t('Compartilhar imagem')}
          </button>}
          {current?.url && current.file
            ? <a className={canShare ? styles.secondary : styles.download} href={current.url} download={current.file.name}>
              <Download aria-hidden size={18} />{t('Baixar imagem')}</a>
            : <button type="button" className={styles.download} disabled><Download aria-hidden size={18} />{t('Baixar imagem')}</button>}
          {current?.url && (!canShare || failed === options) && <small>
            {t('Para postar no X, baixe a imagem e anexe-a no compositor.')}
            {' '}<a href="https://x.com/compose/post" target="_blank" rel="noopener noreferrer">{t('Abrir compositor do X')}</a>
          </small>}
          <div role="status">{failed === options && t('Não foi possível compartilhar a imagem. Você ainda pode baixá-la.')}</div>
        </div>
      </div>
    </div>
  </dialog>;
}
