import { useState } from 'react';
import styles from './AuthLayout.module.css';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  error?: string;
};

export default function PasswordField({ id, label, value, onChange, autoComplete, minLength, error }: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label} <span aria-hidden="true">*</span></label>
      <div className={styles.password}>
        <input id={id} type={visible ? 'text' : 'password'} required
          autoComplete={autoComplete} minLength={minLength} maxLength={72}
          value={value} onChange={(event) => onChange(event.target.value)}
          placeholder={minLength ? `Ít nhất ${minLength} ký tự` : 'Nhập mật khẩu'}
          aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
        <button type="button" onClick={() => setVisible(!visible)}
          aria-label={`${visible ? 'Ẩn' : 'Hiện'} ${label.toLowerCase()}`} aria-pressed={visible}>
          {visible ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
      {error && <p id={`${id}-error`} className={styles.fieldError} role="alert">{error}</p>}
    </div>
  );
}
