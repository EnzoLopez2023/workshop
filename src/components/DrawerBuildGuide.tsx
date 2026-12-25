import { useMemo } from 'react';
import { formatBoth } from '../lib/bothUnits';
import BuildGuideView from './BuildGuideView';
import { drawerGuideSteps } from '../lib/drawerGuide';
import { boxedDrawers, finishColors, type DrawerConfig, type DrawerPlan } from '../lib/drawerUnit';
import { type LengthUnit } from '../lib/shelving';

interface Props {
  plan: DrawerPlan;
  config: DrawerConfig;
  units: LengthUnit;
  /** Heading for the printed guide, e.g. the project name. */
  title?: string;
  /** Build tracker: finished step ids and where to save them. */
  progress?: { done: string[]; onChange: (done: string[]) => void; status?: string };
}

export default function DrawerBuildGuide({ plan, config, units, progress, title = 'Drawer unit' }: Props) {
  const guide = useMemo(() => drawerGuideSteps(plan, config, units), [plan, config, units]);
  const f = (inches: number) => formatBoth(inches, units);
  const subtitle = `${f(plan.overallWidth)} wide × ${f(plan.totalHeight)} tall × ${f(plan.overallDepth)} deep · `
    + `${boxedDrawers(plan).length} drawer${boxedDrawers(plan).length === 1 ? '' : 's'} on ${f(plan.slideLength)} slides · ${f(config.thickness)} case, ${f(config.boxThickness)} boxes`;
  return (
    <BuildGuideView
      guide={guide}
      width={plan.run ? plan.run.width : plan.overallWidth}
      height={plan.totalHeight}
      depth={plan.caseDepth}
      wallMounted={false}
      units={units}
      title={title}
      subtitle={subtitle}
      progress={progress}
      colors={finishColors(config.finish)}
    />
  );
}
