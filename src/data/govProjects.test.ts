import { describe, expect, it } from 'vitest';
import { byMinistry, parseGovProjects, projectsInArea } from './govProjects';
import type { Area } from './area';

const names = new Map([['11', 'Nyarugenge'], ['12', 'Gasabo'], ['41', 'Rulindo']]);
const rows = [
  { project_no: 1, project_name: 'Dairy  Development', ministry: 'MINAGRI', budget_agency: 'RAB', district: 'Gasabo' },
  { project_no: 1, project_name: 'Dairy Development', ministry: 'MINAGRI', budget_agency: 'RAB', district: 'RULINDO' },
  { project_no: 2, project_name: 'TVET Phase II', ministry: 'MINEDUC', budget_agency: 'RTB', district: 'Not specified' },
  { project_no: 3, project_name: 'Volcanoes Resilience', ministry: 'MoE', budget_agency: 'REMA', district: 'Nyarugenge' },
  { project_no: 4, project_name: 'Volcanoes Resilience', ministry: 'MoE', budget_agency: 'REMA', district: 'Gasabo' },
];

describe('parseGovProjects', () => {
  it('makes one project per name, with the districts it runs in, and flags national programmes', () => {
    const p = parseGovProjects(rows, names);
    expect(p.map((x) => [x.name, x.districts, x.national])).toEqual([
      ['Dairy Development', ['12', '41'], false],
      ['Volcanoes Resilience', ['11', '12'], false],
      ['TVET Phase II', [], true],
    ]);
  });
});

describe('projectsInArea and byMinistry', () => {
  it('keeps the projects running in the area, national ones only for Rwanda, and counts them per ministry', () => {
    const p = parseGovProjects(rows, names);
    const rulindo = { code: '41', level: 'district', names: { province: 'Northern', district: 'Rulindo' }, districtIds: ['41'] } as Area;
    expect(projectsInArea(p, rulindo).map((x) => x.name)).toEqual(['Dairy Development']);
    expect(projectsInArea(p, null)).toHaveLength(3);
    expect(byMinistry(p)).toEqual([{ ministry: 'MINAGRI', count: 1 }, { ministry: 'MINEDUC', count: 1 }, { ministry: 'MoE', count: 1 }]);
  });
});
