"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "@/components/icon";

export function Spinner({ label }: { label?: string }) {
  return (
    <span aria-hidden={label ? undefined : true} className="spinner" role={label ? "status" : undefined}>
      <span className="spinner-ring" />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

export function Skeleton({
  width,
  height,
  radius,
  className = "",
}: {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`skeleton ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
    />
  );
}

export function SkeletonText({ lines = 3 }: { lines?: number }) {
  return (
    <span className="skeleton-stack" aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          height={12}
          key={index}
          width={index === lines - 1 ? "62%" : "100%"}
        />
      ))}
    </span>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="stat-grid">
      {Array.from({ length: count }).map((_, index) => (
        <div className="stat-card skeleton-card" key={index}>
          <Skeleton height={14} width="42%" />
          <Skeleton height={30} width="64%" />
          <Skeleton height={10} width="52%" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div aria-hidden="true" className="skeleton-table">
      <div className="skeleton-table-row skeleton-table-head">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton height={12} key={index} width={`${60 + (index % 3) * 12}%`} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div className="skeleton-table-row" key={rowIndex}>
          {Array.from({ length: columns }).map((_, index) => (
            <Skeleton
              height={12}
              key={index}
              width={`${44 + ((rowIndex + index) % 4) * 13}%`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonForm({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="skeleton-form">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="skeleton-field" key={index}>
          <Skeleton height={11} width="28%" />
          <Skeleton height={40} width="100%" radius={10} />
        </div>
      ))}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {subtitle ? <p className="page-intro">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-heading-actions">{actions}</div> : null}
    </header>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "primary";
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function EmptyState({
  icon = "box",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span aria-hidden="true" className="empty-state-icon">
        <Icon name={icon} />
      </span>
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: IconName;
  busy?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost";
};

export function Button({
  icon,
  busy,
  variant = "primary",
  children,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  const variantClass =
    variant === "primary"
      ? "primary-button"
      : variant === "secondary"
        ? "secondary-button"
        : variant === "danger"
          ? "danger-button"
          : "ghost-button";
  return (
    <button
      className={`${variantClass}${busy ? " is-busy" : ""} ${className}`.trim()}
      disabled={disabled || busy}
      {...props}
    >
      {busy ? <Spinner /> : icon ? <Icon className="button-icon" name={icon} /> : null}
      <span>{children}</span>
    </button>
  );
}

export function ActionLink({
  href,
  icon,
  children,
  variant = "secondary",
  className = "",
}: {
  href: string;
  icon?: IconName;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  const variantClass =
    variant === "primary"
      ? "primary-button"
      : variant === "secondary"
        ? "secondary-button"
        : "ghost-button";
  return (
    <a className={`${variantClass} ${className}`.trim()} href={href}>
      {icon ? <Icon className="button-icon" name={icon} /> : null}
      <span>{children}</span>
    </a>
  );
}

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  toggleLabels?: { show: string; hide: string };
};

export function PasswordInput({
  label,
  hint,
  error,
  id,
  className = "",
  toggleLabels,
  ...props
}: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  const showLabel = toggleLabels?.show ?? "Show password";
  const hideLabel = toggleLabels?.hide ?? "Hide password";

  return (
    <div className={`field ${className}`.trim()}>
      {label ? <label htmlFor={inputId}>{label}</label> : null}
      <span className="password-field">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          {...props}
        />
        <button
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          className="password-toggle"
          onClick={() => setVisible((current) => !current)}
          tabIndex={0}
          type="button"
        >
          <Icon name={visible ? "eyeOff" : "eye"} />
        </button>
      </span>
      {hint ? <span className="field-help">{hint}</span> : null}
      {error ? <span className="field-error">{error}</span> : null}
    </div>
  );
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled,
  autoFocus,
  id,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  label?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = useMemo(
    () => Array.from({ length }, (_, index) => value[index] ?? ""),
    [length, value],
  );

  function setAt(index: number, digit: string) {
    const next = digits.slice();
    next[index] = digit;
    onChange(next.join("").replace(/\D/g, "").slice(0, length));
  }

  return (
    <div className="otp-input" id={id} role="group" aria-label={label ?? "Verification code"}>
      {digits.map((digit, index) => (
        <input
          aria-label={`${label ?? "Digit"} ${index + 1}`}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={autoFocus && index === 0}
          disabled={disabled}
          inputMode="numeric"
          key={index}
          maxLength={1}
          onChange={(event) => {
            const nextDigit = event.target.value.replace(/\D/g, "").slice(-1);
            setAt(index, nextDigit);
            if (nextDigit && index < length - 1) {
              refs.current[index + 1]?.focus();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !digits[index] && index > 0) {
              refs.current[index - 1]?.focus();
              setAt(index - 1, "");
              event.preventDefault();
            }
            if (event.key === "ArrowLeft" && index > 0) {
              refs.current[index - 1]?.focus();
            }
            if (event.key === "ArrowRight" && index < length - 1) {
              refs.current[index + 1]?.focus();
            }
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
            if (pasted) {
              event.preventDefault();
              onChange(pasted);
              refs.current[Math.min(pasted.length, length - 1)]?.focus();
            }
          }}
          ref={(element) => {
            refs.current[index] = element;
          }}
          value={digit}
        />
      ))}
    </div>
  );
}

export type SelectOption = {
  value: string;
  label: string;
  meta?: string;
  disabled?: boolean;
};

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder,
  id,
  label,
  disabled,
  className = "",
  emptyLabel = "No matches found",
}: {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
  emptyLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const selected = options.find((option) => option.value === value) ?? null;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(needle) ||
        (option.meta ?? "").toLowerCase().includes(needle) ||
        option.value.toLowerCase().includes(needle),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className={`searchable-select ${className}`.trim()} ref={wrapperRef}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        className="searchable-select-trigger"
        disabled={disabled}
        id={id}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span className={selected ? "" : "searchable-placeholder"}>
          {selected ? selected.label : placeholder ?? "Select"}
        </span>
        <Icon name="chevronDown" />
      </button>
      {open ? (
        <div className="searchable-select-menu" role="listbox">
          <div className="searchable-select-search">
            <Icon name="search" />
            <input
              aria-label="Search options"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search..."
              ref={searchRef}
              value={query}
            />
          </div>
          <div className="searchable-select-options">
            {filtered.length === 0 ? (
              <p className="searchable-empty">{emptyLabel}</p>
            ) : (
              filtered.map((option) => (
                <button
                  aria-selected={option.value === value}
                  className={`searchable-option${option.value === value ? " is-selected" : ""}`}
                  disabled={option.disabled}
                  key={option.value}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                    setQuery("");
                  }}
                  role="option"
                  type="button"
                >
                  <span>
                    <strong>{option.label}</strong>
                    {option.meta ? <small>{option.meta}</small> : null}
                  </span>
                  {option.value === value ? <Icon name="check" /> : null}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-layer" role="presentation">
      <button aria-label="Close dialog" className="modal-backdrop" onClick={onClose} type="button" />
      <section aria-modal="true" className={`modal-card modal-${size}`} role="dialog">
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button aria-label="Close dialog" className="icon-button" onClick={onClose} type="button">
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-footer">{footer}</footer> : null}
      </section>
    </div>
  );
}

export function InlineNotice({
  kind = "success",
  children,
}: {
  kind?: "success" | "error" | "info";
  children: ReactNode;
}) {
  return (
    <p
      className={kind === "error" ? "form-error" : kind === "info" ? "info-notice" : "auth-notice"}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

export function formatMinor(
  minor: string | bigint,
  currency: string,
  locale = "en",
) {
  const value = typeof minor === "bigint" ? minor : BigInt(/^\d+$/.test(minor) ? minor : "0");
  const whole = value / BigInt(100);
  const fraction = (value % BigInt(100)).toString().padStart(2, "0");
  return `${currency} ${new Intl.NumberFormat(locale).format(Number(whole))}.${fraction}`;
}

export function statusTone(status: string): "neutral" | "success" | "warning" | "danger" | "info" {
  const normalized = status.toUpperCase();
  if (["ACTIVE", "COMPLETED", "PAID", "VERIFIED", "CONFIRMED", "APPROVED"].includes(normalized)) return "success";
  if (["PENDING", "PENDING_VERIFICATION", "PROVISIONING_TLS", "SETUP_ONLY", "DRAFT", "ISSUED"].includes(normalized)) return "warning";
  if (["REJECTED", "FAILED", "CANCELED", "SUSPENDED", "CLOSED", "VOIDED", "VOID", "OVERDUE", "DISABLED"].includes(normalized)) return "danger";
  if (["VERIFIED", "READ_ONLY", "INVITED"].includes(normalized)) return "info";
  return "neutral";
}
