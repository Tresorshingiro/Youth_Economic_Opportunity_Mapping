import type { Area } from './area';

/**
 * Government projects (Hosted/Government_Project, layer 20): one row per project and district it runs in, with
 * the ministry and budget agency. A project with no district ("Not specified") is a national programme.
 */
export const GOV_PROJECT_FIELDS = 'project_no,project_name,ministry,budget_agency,district';

export interface GovProject {
  /** The project's name (the number repeats under two names in one case, so the name is the key). */
  name: string;
  ministry: string;
  agency: string;
  /** District ids it runs in; empty for a national programme. */
  districts: string[];
  national: boolean;
}

const tidy = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** Rows to projects, districts matched by name (case ignored); most districts first, then by name. */
export function parseGovProjects(rows: Record<string, unknown>[], districtNames: Map<string, string>): GovProject[] {
  const idOf = new Map([...districtNames].map(([id, name]) => [name.trim().toUpperCase(), id]));
  const byName = new Map<string, GovProject>();
  for (const r of rows) {
    const name = tidy(r.project_name);
    if (!name) continue;
    const p = byName.get(name.toUpperCase()) ?? { name, ministry: tidy(r.ministry) || 'Not recorded', agency: tidy(r.budget_agency), districts: [], national: false };
    const district = tidy(r.district);
    const id = idOf.get(district.toUpperCase());
    if (id) {
      if (!p.districts.includes(id)) p.districts.push(id);
    } else p.national = true;
    byName.set(name.toUpperCase(), p);
  }
  return [...byName.values()].sort((a, b) => b.districts.length - a.districts.length || a.name.localeCompare(b.name));
}

/** Projects running in the area (by district: below district level, the district's projects); national ones on Rwanda only. */
export function projectsInArea(projects: GovProject[], area: Area | null): GovProject[] {
  if (!area) return projects;
  const ids = new Set(area.districtIds);
  return projects.filter((p) => p.districts.some((d) => ids.has(d)));
}

/** Projects per ministry, most first. */
export function byMinistry(projects: GovProject[]): { ministry: string; count: number }[] {
  const m = new Map<string, number>();
  for (const p of projects) m.set(p.ministry, (m.get(p.ministry) ?? 0) + 1);
  return [...m].map(([ministry, count]) => ({ ministry, count })).sort((a, b) => b.count - a.count || a.ministry.localeCompare(b.ministry));
}
