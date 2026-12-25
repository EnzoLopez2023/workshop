// Form controls and drawing helpers shared by the Shelf Builder and Drawer Builder.

import { createContext, useContext, useState } from 'react';
import { AlertCircle, AlertTriangle, ChevronDown, ChevronRight, Lock, Minus, Plus } from 'lucide-react';
import { autoUpdate, flip, FloatingPortal, offset, shift, useDismiss, useFloating, useFocus, useHover, useInteractions, useRole } from '@floating-ui/react';
import { IconButton } from './ui';
import { otherLength, splitBoth, withBothUnits } from '../lib/bothUnits';
import { lengthToField, parseLength, type LengthUnit } from '../lib/shelving';

// ── Controls ──────────────────────────────────────────────────────────────────

export function LengthField({
  unit, label, value, onChange, hint, error, disabled, placeholder,
}: {
  unit: LengthUnit;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const inches = error || !value.trim() ? null : parseLength(value, unit);
  const tip = hint && withBothUnits(hint);
  return (
    <label className="form-field" title={tip}>
      <span className="form-field-label">{label}{inches !== null && <small className="shelf-other-unit">{otherLength(inches, unit)}</small>}</span>
      <span className="shelf-inch-input">
        <input
          value={value}
          inputMode="decimal"
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          onChange={e => onChange(e.target.value)}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
      {error ? <small className="shelf-field-error">{error}</small> : tip && <small>{tip}</small>}
    </label>
  );
}

export function Stepper({
  value, min, max, onChange, labelledBy, noun,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  labelledBy: string;
  noun: string;
}) {
  return (
    <div className="shelf-stepper" role="group" aria-labelledby={labelledBy}>
      <IconButton label={`Remove a ${noun}`} onClick={() => onChange(value - 1)} disabled={value <= min}>
        <Minus size={16} aria-hidden="true" />
      </IconButton>
      <output aria-live="polite">{value}</output>
      <IconButton label={`Add a ${noun}`} onClick={() => onChange(value + 1)} disabled={value >= max}>
        <Plus size={16} aria-hidden="true" />
      </IconButton>
    </div>
  );
}

/**
 * A checkbox with a label and a hint. When it's blocked by another setting, pass the reason:
 * it's greyed out with a lock, and the reason shows as a tooltip on hover or keyboard focus.
 */
export function Toggle({
  label, checked, onChange, hint, disabled, disabledReason,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
  /** Why it can't be turned on right now; makes it disabled and explains on hover or focus. */
  disabledReason?: string;
}) {
  const reason = disabledReason ? withBothUnits(disabledReason) : undefined;
  const tip = hint && withBothUnits(hint);
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context } = useFloating({
    open: open && !!reason,
    onOpenChange: setOpen,
    placement: 'top-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const hover = useHover(context, { enabled: !!reason, delay: { open: 120, close: 0 } });
  const focus = useFocus(context, { enabled: !!reason });
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'tooltip' });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role]);
  return (
    <>
      <label
        ref={refs.setReference}
        className={`shelf-toggle${reason ? ' is-blocked' : ''}`}
        title={tip}
        // A disabled checkbox can't take focus, so the label does, to reach the reason by keyboard.
        tabIndex={reason ? 0 : undefined}
        {...(reason ? getReferenceProps() : {})}
      >
        <input type="checkbox" checked={checked} disabled={disabled || !!reason} onChange={e => onChange(e.target.checked)} />
        <span>
          <span className="shelf-toggle-label">
            {label}
            {reason && <Lock size={12} aria-hidden="true" className="shelf-toggle-lock" />}
          </span>
          {tip && <small>{tip}</small>}
        </span>
      </label>
      {open && reason && (
        <FloatingPortal>
          <div ref={refs.setFloating} className="tooltip tooltip-wrap" style={floatingStyles} {...getFloatingProps()}>
            {reason}
          </div>
        </FloatingPortal>
      )}
    </>
  );
}

/** A collapsible group of properties in the workbench inspector. */
/** True while the open design is locked: every inspector section's fields are disabled (the headings still fold). */
export const InspectorLockContext = createContext(false);

export function InspectorSection({ id, title, open, onToggle, children }: {
  id: string; title: string; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  const locked = useContext(InspectorLockContext);
  return (
    <div className={`wb-section${open ? ' is-open' : ''}`} id={id}>
      <button type="button" className="wb-section-head" aria-expanded={open} onClick={onToggle}>
        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        {title}
      </button>
      {open && (
        <div className="wb-section-body">
          {locked ? <fieldset className="wb-lock-fieldset" disabled>{children}</fieldset> : children}
        </div>
      )}
    </div>
  );
}

const CUSTOM_CHOICE = '__custom';

/**
 * A plywood thickness as a drop-down of the usual sizes; "Custom…" shows a box for any other size.
 * `sameAsCase` adds a choice that clears it.
 */
export function ThicknessSelect({ units, presets, label, value, error, placeholder, hint, onChange, sameAsCase = false }: {
  units: LengthUnit; presets: string[]; label: string; value: string; error?: string; placeholder?: string; hint?: string;
  onChange: (value: string) => void; sameAsCase?: boolean;
}) {
  const [forceCustom, setForceCustom] = useState(false);
  const current = value.trim() ? parseLength(value, units) : null;
  const match = presets.find(preset => current !== null && Math.abs(parseLength(preset, units)! - current) < 0.002);
  const same = sameAsCase && !value.trim();
  const custom = forceCustom || Boolean(error) || (!same && !match);
  const selected = custom ? CUSTOM_CHOICE : same ? '' : match!;
  return (
    <>
      <label className="form-field" title={hint && withBothUnits(hint)}>
        <span className="form-field-label">{label}</span>
        <select
          value={selected}
          onChange={e => {
            const choice = e.target.value;
            if (choice === CUSTOM_CHOICE) { setForceCustom(true); return; }
            setForceCustom(false);
            onChange(choice === '' ? '' : lengthToField(parseLength(choice, units)!, units));
          }}
        >
          {sameAsCase && <option value="">{placeholder ?? 'Same as case'}</option>}
          {presets.map(preset => <option key={preset} value={preset}>{withBothUnits(preset)}</option>)}
          <option value={CUSTOM_CHOICE}>Custom…</option>
        </select>
      </label>
      {custom && <LengthField unit={units} label="Custom size" value={value} error={error} onChange={onChange} />}
    </>
  );
}

/**
 * Everything wrong with the design in one list: each unreadable measurement jumps to its
 * field when clicked (the field's own message is its label), with the plan's errors and notes below.
 */
export function IssuesPanel({ errors, warnings, fieldErrors, onJump }: {
  errors: string[]; warnings: string[]; fieldErrors: Record<string, string | undefined>; onJump?: () => void;
}) {
  const fields = [...new Set(Object.values(fieldErrors).filter((m): m is string => !!m))];
  const jump = (message: string) => {
    onJump?.();
    // A section that's folded away has no field to find until it opens.
    window.setTimeout(() => {
      const el = [...document.querySelectorAll<HTMLElement>('.shelf-field-error')].find(x => x.textContent === message);
      const target = el?.closest('label') ?? el;
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('is-flash');
      window.setTimeout(() => target.classList.remove('is-flash'), 1600);
      target.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true });
    }, 60);
  };
  const problems = fields.length + errors.length;
  if (problems + warnings.length === 0) return null;
  return (
    <details className="builder-issues" open={problems > 0}>
      <summary>
        {problems > 0 ? <><AlertCircle size={16} aria-hidden="true" /> {problems} thing{problems === 1 ? '' : 's'} to fix</> : <AlertTriangle size={16} aria-hidden="true" />}
        {problems > 0 && warnings.length > 0 ? ' · ' : ' '}
        {warnings.length > 0 ? `${warnings.length} note${warnings.length === 1 ? '' : 's'}` : ''}
      </summary>
      {problems > 0 && (
        <ul className="drawer-error-list issues-list" role="alert">
          {fields.map(m => (
            <li key={m}><button type="button" className="issue-jump" onClick={() => jump(m)} title="Go to this setting">{m}</button></li>
          ))}
          {errors.map(e => <li key={e}>{withBothUnits(e)}</li>)}
        </ul>
      )}
      {warnings.length > 0 && <ul className="builder-notes" role="status">{warnings.map(w => <li key={w}>{withBothUnits(w)}</li>)}</ul>}
    </details>
  );
}

/** A dual length on two lines, the other unit small underneath. */
export function BothUnits({ text }: { text: string }) {
  const { main, other } = splitBoth(text);
  return <span className="both-units">{main}{other && <small className="shelf-other-unit">{other}</small>}</span>;
}

export function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  const { main, other } = splitBoth(value);
  return (
    <div className={accent ? 'is-accent' : undefined}>
      <dt>{label}</dt>
      <dd>{main}{other && <small className="shelf-other-unit">{other}</small>}</dd>
    </div>
  );
}

// ── Drawing dimensions ──────────────────────────────────────────────────────

/** A dimension's two units sit either side of its line: the design's own unit, then the other, smaller. */
export function DimH({ x1, x2, y, label, fs }: { x1: number; x2: number; y: number; label: string; fs: number }) {
  const tick = fs * 0.5;
  const { main, other } = splitBoth(label);
  return (
    <g className="shelf-dim">
      <line x1={x1} y1={y} x2={x2} y2={y} />
      <line x1={x1} y1={y - tick} x2={x1} y2={y + tick} />
      <line x1={x2} y1={y - tick} x2={x2} y2={y + tick} />
      <text className="shelf-dim-text" x={(x1 + x2) / 2} y={y - tick * 0.6} fontSize={fs} textAnchor="middle">{main}</text>
      {other && <text className="shelf-dim-text is-other" x={(x1 + x2) / 2} y={y + fs * 0.95} fontSize={fs * 0.8} textAnchor="middle">{other}</text>}
    </g>
  );
}

export function DimV({ y1, y2, x, label, fs }: { y1: number; y2: number; x: number; label: string; fs: number }) {
  const tick = fs * 0.5;
  const cy = (y1 + y2) / 2;
  const { main, other } = splitBoth(label);
  // Turned text would run past a short span, so there both units sit level beside the line.
  const span = Math.abs(y2 - y1);
  const level = span < Math.max(main.length, (other?.length ?? 0) * 0.8) * fs * 0.62;
  const levelFs = Math.min(fs, span / (other ? 1.95 : 1.1));
  return (
    <g className="shelf-dim">
      <line x1={x} y1={y1} x2={x} y2={y2} />
      <line x1={x - tick} y1={y1} x2={x + tick} y2={y1} />
      <line x1={x - tick} y1={y2} x2={x + tick} y2={y2} />
      {level ? (
        <text className="shelf-dim-text" x={x + tick * 1.4} y={cy + levelFs * (other ? -0.1 : 0.35)} fontSize={levelFs}>
          {main}
          {other && <tspan className="is-other" x={x + tick * 1.4} dy="1.1em" fontSize={levelFs * 0.8}>{other}</tspan>}
        </text>
      ) : <>
      <text className="shelf-dim-text" x={x + tick * 0.8} y={cy} fontSize={fs} transform={`rotate(90 ${x + tick * 0.8} ${cy})`} textAnchor="middle">{main}</text>
      {other && <text className="shelf-dim-text is-other" x={x - fs * 0.95} y={cy} fontSize={fs * 0.8} transform={`rotate(90 ${x - fs * 0.95} ${cy})`} textAnchor="middle">{other}</text>}
      </>}
    </g>
  );
}
