import { AlertTriangle, Briefcase, Building2, GraduationCap, HardHat, Laptop, UserX, Users, type LucideIcon } from 'lucide-react';
import type { YouthTab } from '../hooks/useYouthTab';

const TABS: { id: YouthTab; label: string; icon: LucideIcon; hint: string }[] = [
  { id: 'population', label: 'Youth population', icon: Users, hint: 'Where young people live, by district, age and sex' },
  { id: 'economy', label: 'Economic activity', icon: Briefcase, hint: 'Where working youth work (EICV7) and opportunities mapped per district' },
  { id: 'education', label: 'Education', icon: GraduationCap, hint: 'Literacy, TVET, school progression, graduates and education completed' },
  { id: 'ict', label: 'ICT', icon: Laptop, hint: 'Computer literacy and internet use' },
  { id: 'labour', label: 'Labour', icon: HardHat, hint: 'Employment, unemployment and the labour force' },
  { id: 'neet', label: 'NEET', icon: UserX, hint: 'Youth not in employment, education or training' },
  { id: 'centres', label: 'Youth centres', icon: Building2, hint: 'Youth centres and the programmes they run' },
];

/** The Youth page's topics; a tab whose source table failed carries a warning. */
export default function YouthTabs({ tab, onTab, failed = [] }: { tab: YouthTab; onTab: (t: YouthTab) => void; failed?: YouthTab[] }) {
  const base = 'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-2 text-[13px] font-medium transition';
  return (
    <div className="flex items-end gap-1 border-b border-line max-sm:-mx-3 max-sm:overflow-x-auto max-sm:px-3 [scrollbar-width:none] sm:flex-wrap print:hidden">
      <div role="tablist" aria-label="Youth topics" className="contents">
        {TABS.map(({ id, label, icon: Icon, hint }) => {
          const on = tab === id;
          return (
            <button key={id} type="button" role="tab" aria-selected={on} onClick={() => onTab(id)} title={hint}
              className={`${base} ${on ? 'text-ink' : 'text-muted hover:text-ink'}`}>
              <Icon size={14} aria-hidden className={on ? 'text-accent' : ''} />
              {label}
              {failed.includes(id) && (
                <span role="img" aria-label={`${label} could not be loaded`} title={`${label} could not be loaded`} className="text-amber-500">
                  <AlertTriangle size={13} aria-hidden />
                </span>
              )}
              {on && <span aria-hidden className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
