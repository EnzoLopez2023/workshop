// The one Countertop group in the Built-in Studio: a single cabinet's countertop, the
// countertop under its bookcase, or a wall run's, with the same settings for each.

import type { ReactNode } from 'react';
import { SegmentedControl } from './ui';
import { LengthField, Toggle } from './builderControls';
import type { LengthUnit } from '../lib/shelving';

export interface CountertopValue {
  material: 'plywood' | 'butcher';
  layers: 1 | 2;
  /** Butcher block only, as typed. */
  thickness: string;
  overhangFront: string;
  overhangSides: string;
}

const MATERIAL_OPTIONS = [
  { value: 'plywood', label: 'Plywood' },
  { value: 'butcher', label: 'Butcher block' },
] as const;

const LAYER_OPTIONS = [
  { value: '1', label: 'Single' },
  { value: '2', label: 'Double thickness' },
] as const;

export default function DrawerCountertopFields({ value: c, units, errors, onChange, toggle, note }: {
  value: CountertopValue;
  units: LengthUnit;
  errors: Partial<Record<'thickness' | 'overhangFront' | 'overhangSides', string>>;
  onChange: (patch: Partial<CountertopValue>) => void;
  /** Whether there's a countertop at all; left out when there always is (a wall run). */
  toggle?: { label: string; checked: boolean; hint: string; disabledReason?: string; onChange: (on: boolean) => void };
  note?: ReactNode;
}) {
  const on = toggle ? toggle.checked && !toggle.disabledReason : true;
  return (
    <fieldset className="shelf-group is-titled" data-tour="fs-countertop" data-part="countertop" id="drawer-countertop">
      <legend>Countertop</legend>
      {toggle && (
        <Toggle label={toggle.label} checked={on} hint={toggle.hint} disabledReason={toggle.disabledReason} onChange={toggle.onChange} />
      )}
      {on && (
        <>
          <SegmentedControl label="Countertop" value={c.material} options={MATERIAL_OPTIONS} onChange={material => onChange({ material })} />
          <div className="shelf-field-grid">
            {c.material === 'plywood'
              ? <SegmentedControl label="Thickness" value={String(c.layers) as '1' | '2'} options={LAYER_OPTIONS} onChange={v => onChange({ layers: v === '2' ? 2 : 1 })} />
              : <LengthField unit={units} label="Top thickness" value={c.thickness} error={errors.thickness} hint="1 1/2″ is common." onChange={thickness => onChange({ thickness })} />}
            <LengthField unit={units} label="Front overhang" value={c.overhangFront} error={errors.overhangFront} hint="Past the drawer fronts." onChange={overhangFront => onChange({ overhangFront })} />
            <LengthField unit={units} label="End overhang" value={c.overhangSides} error={errors.overhangSides} hint="Only over the ends that show." onChange={overhangSides => onChange({ overhangSides })} />
          </div>
          {note}
        </>
      )}
    </fieldset>
  );
}
