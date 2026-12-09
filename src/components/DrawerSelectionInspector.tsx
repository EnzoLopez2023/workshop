// The Built-in Studio's settings for one thing picked in the 3D view (or from the chips over
// it): a cabinet or desk gap in a wall run, one on the return, or the corner itself. Only
// that thing's settings show, so a wall of built-ins is edited one cabinet at a time.

import { ArrowLeft, ArrowRight, Trash2, X } from 'lucide-react';
import { Button, SegmentedControl } from './ui';
import { LengthField } from './builderControls';
import { BlindControls, CabinetControls, blindIndexOf, cornerOf, type CornerFields, type SectionField } from './DrawerRunFields';
import type { RunFields, RunPosition } from '../lib/drawerRun';
import type { DrawerPlan } from '../lib/drawerUnit';
import type { LengthUnit } from '../lib/shelving';

/** One thing that can be picked: a main-run section, a return section, or the corner. */
export interface SelectionChip { key: string; label: string; detail: string }

/** Everything in a wall run that can be picked, in order: main run, the corner, the return. */
export function runChips(r: RunFields | undefined, plan: DrawerPlan | null, fmt: (inches: number) => string): SelectionChip[] {
  if (!r?.enabled) return [];
  const run = plan?.run ?? null;
  const blind = blindIndexOf(r);
  const corner = cornerOf(r);
  const chips: SelectionChip[] = [];
  let cab = 0;
  let desk = 0;
  r.sections.forEach((s, i) => {
    const w = run?.sections[i]?.width;
    chips.push(s.kind === 'cabinet'
      ? { key: `run:${i}`, label: i === blind ? `Cabinet ${++cab} · blind` : `Cabinet ${++cab}`, detail: w !== undefined ? fmt(w) : '' }
      : { key: `run:${i}`, label: `Desk gap ${++desk}`, detail: w !== undefined ? fmt(w) : '' });
  });
  if (corner.enabled) {
    chips.push({ key: 'corner', label: 'Corner', detail: (corner.style ?? 'open') === 'blind' ? 'blind' : 'open' });
    let rc = 0;
    let rd = 0;
    corner.sections.forEach((s, i) => {
      const w = run?.corner?.sections[i]?.width;
      chips.push({ key: `ret:${i}`, label: s.kind === 'cabinet' ? `Return cabinet ${++rc}` : `Return desk gap ${++rd}`, detail: w !== undefined ? fmt(w) : '' });
    });
  }
  return chips;
}

interface Props {
  focus: string;
  value: RunFields;
  plan: DrawerPlan | null;
  units: LengthUnit;
  fmt: (inches: number) => string;
  /** Run errors, keyed as DrawerRunFields has them ("sections.N", "corner.wallLength", …). */
  errors: Partial<Record<string, string>>;
  cabinetWidth: string;
  designPositions: RunPosition[];
  onChange: (patch: Partial<RunFields>) => void;
  /** Pick something else (null: back to the whole unit). */
  onFocus: (key: string | null) => void;
  /** Show the whole unit's drawers and doors (shared by every plain copy). */
  onEditDesign: () => void;
}

const END_OPTIONS = [{ value: 'wall', label: 'Wall' }, { value: 'open', label: 'Open' }] as const;
const STYLE_OPTIONS = [{ value: 'blind', label: 'Blind cabinet' }, { value: 'open', label: 'Open bay' }] as const;
const SIDE_OPTIONS = [{ value: 'left', label: 'Left end' }, { value: 'right', label: 'Right end' }] as const;

export default function DrawerSelectionInspector({ focus, value: r, plan, units, fmt, errors, cabinetWidth, designPositions, onChange, onFocus, onEditDesign }: Props) {
  const corner = cornerOf(r);
  const setCorner = (patch: Partial<CornerFields>) => onChange({ corner: { ...corner, ...patch } });
  const run = plan?.run ?? null;
  const chips = runChips(r, plan, fmt);
  const chip = chips.find(c => c.key === focus);
  const [kind, num] = focus.split(':');
  const i = Number(num);
  const onReturn = kind === 'ret';
  const list = onReturn ? corner.sections : r.sections;
  const section: SectionField | undefined = kind === 'corner' ? undefined : list[i];
  if (!chip || (kind !== 'corner' && !section)) return null;
  const blind = !onReturn && kind === 'run' && i === blindIndexOf(r);
  const secPlan = kind === 'corner' ? null : onReturn ? run?.corner?.sections[i] : run?.sections[i];
  const depth = plan ? plan.overallDepth : null;
  const height = plan ? plan.overallHeight : null;
  const blindDepth = blind ? run?.corner?.blind?.depth ?? null : null;

  const setSection = (patch: Partial<SectionField>) => {
    const next = list.map((s, k) => (k === i ? { ...s, ...patch } : s));
    if (onReturn) setCorner({ sections: next });
    else onChange({ sections: next });
  };
  const move = (by: number) => {
    const next = [...list];
    const [s] = next.splice(i, 1);
    next.splice(i + by, 0, s);
    if (onReturn) setCorner({ sections: next });
    else onChange({ sections: next });
    onFocus(`${kind}:${i + by}`);
  };
  const remove = () => {
    const next = list.filter((_, k) => k !== i);
    if (onReturn) setCorner({ sections: next });
    else onChange({ sections: next });
    onFocus(null);
  };
  const errorKey = (suffix = '') => `${onReturn ? 'corner.' : ''}sections.${i}${suffix}`;

  // Overall size of what's picked, as the 3D view would measure it.
  const size = secPlan && depth !== null && height !== null
    ? secPlan.kind === 'desk'
      ? `${fmt(secPlan.width)} of knee space`
      : `Case ${fmt(secPlan.width + (blindDepth ?? 0))} W × ${fmt(depth)} D × ${fmt(height)} H${blindDepth ? ` (${fmt(secPlan.width)} opening + ${fmt(blindDepth)} blind)` : ''}`
    : kind === 'corner' && run?.corner
      ? `Return ${fmt(run.corner.end - run.corner.start)} long, starting ${fmt(run.corner.start)} from the back wall`
      : '';

  return (
    <div className="drawer-selection" role="region" aria-label={`${chip.label} settings`}>
      <header className="drawer-selection-head">
        <div>
          <h3>{chip.label}</h3>
          {size && <p>{size}</p>}
          {kind !== 'corner' && <p className="drawer-selection-tip">Drag the dot on its side in the view, or click its width to type one.</p>}
        </div>
        <Button variant="ghost" onClick={() => onFocus(null)} title="Back to the whole unit">
          <X size={15} aria-hidden="true" /> Whole unit
        </Button>
      </header>

      {kind === 'corner' ? (
        <fieldset className="shelf-group" data-part="corner">
          <legend>The corner</legend>
          <SegmentedControl label="Corner at the" value={corner.side} options={SIDE_OPTIONS} onChange={side => setCorner({ side })} />
          <SegmentedControl label="Corner square" value={corner.style ?? 'open'} options={STYLE_OPTIONS} onChange={style => setCorner({ style })} />
          {(corner.style ?? 'open') === 'blind' && (
            <BlindControls corner={corner} units={units} fmt={fmt} plan={plan} error={errors['corner.blindDepth']} onChange={setCorner} />
          )}
          <SegmentedControl label="Return ends at" value={corner.end} options={END_OPTIONS} onChange={end => setCorner({ end })} />
          {corner.end === 'wall' && (
            <LengthField unit={units} label="Side wall length" value={corner.wallLength} error={errors['corner.wallLength']}
              hint="From the back wall to the wall the return stops at." onChange={wallLength => setCorner({ wallLength })} />
          )}
        </fieldset>
      ) : section!.kind === 'desk' ? (
        <fieldset className="shelf-group" data-part={focus}>
          <legend>Size</legend>
          <LengthField unit={units} label="Knee space" value={section!.width} error={errors[errorKey()]} onChange={width => setSection({ width })} />
        </fieldset>
      ) : (
        <>
          {blind && (
            <fieldset className="shelf-group" data-part={focus}>
              <legend>Blind corner</legend>
              <BlindControls corner={corner} units={units} fmt={fmt} plan={plan} error={errors['corner.blindDepth']} onChange={setCorner} />
            </fieldset>
          )}
          <fieldset className="shelf-group drawer-selection-cabinet" data-part={focus}>
            <legend>{blind ? 'Opening' : 'Size and fronts'}</legend>
            <CabinetControls s={section!} label={chip.label} units={units} cabinetWidth={cabinetWidth} designPositions={designPositions}
              widthError={errors[errorKey('.width')]} blind={blind} onChange={setSection} onEditDesign={onEditDesign} />
          </fieldset>
        </>
      )}

      {kind !== 'corner' && (
        <div className="drawer-selection-actions">
          <Button variant="ghost" disabled={i === 0} onClick={() => move(-1)}>
            <ArrowLeft size={15} aria-hidden="true" /> {onReturn ? 'Toward the corner' : 'Move left'}
          </Button>
          <Button variant="ghost" disabled={i === list.length - 1} onClick={() => move(1)}>
            {onReturn ? 'Away from the corner' : 'Move right'} <ArrowRight size={15} aria-hidden="true" />
          </Button>
          <Button variant="ghost" disabled={list.length <= 1} onClick={remove}>
            <Trash2 size={15} aria-hidden="true" /> Remove
          </Button>
        </div>
      )}
    </div>
  );
}
